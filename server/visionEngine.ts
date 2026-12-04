import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  BoundingBox,
  Detection,
  HazardAlert,
  MonitoringSession,
  Point2D,
  RestrictedZone,
} from '../src/types/siteguard.ts';
import { db } from './db.ts';
import { calculateWorkerRiskScore } from './riskEngine.ts';

const execFileAsync = promisify(execFile);

export interface VideoMetadata {
  duration_sec: number;
  width: number;
  height: number;
  fps: number;
}

interface RawVisionObject {
  label: 'person' | 'helmet' | 'safety_vest' | 'machinery';
  confidence: number;
  ymin: number; // 0..1000
  xmin: number;
  ymax: number;
  xmax: number;
}

interface TrackState {
  trackingId: string;
  lastBox: BoundingBox;
  lastFrame: number;
}

export type ProgressCallback = (event: {
  type: 'analysis:progress' | 'analysis:detection' | 'analysis:alert' | 'analysis:complete' | 'analysis:error';
  sessionId: string;
  payload: Record<string, unknown>;
}) => void;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in server secrets. Configure GEMINI_API_KEY in Settings -> Secrets or switch to Demo Mode.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function probeMediaMetadata(filePath: string): Promise<VideoMetadata> {
  const ext = path.extname(filePath).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    try {
      const { stdout } = await execFileAsync('ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height',
        '-of',
        'json',
        filePath,
      ]);
      const parsed = JSON.parse(stdout);
      const stream = parsed.streams?.[0] ?? {};
      return {
        duration_sec: 1,
        width: Number(stream.width) || 1280,
        height: Number(stream.height) || 720,
        fps: 1,
      };
    } catch {
      return { duration_sec: 1, width: 1280, height: 720, fps: 1 };
    }
  }

  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height,r_frame_rate,duration:format=duration',
      '-of',
      'json',
      filePath,
    ]);
    const parsed = JSON.parse(stdout);
    const stream = parsed.streams?.[0] ?? {};
    const format = parsed.format ?? {};
    const rawFps = String(stream.r_frame_rate ?? '25/1');
    const [num, den] = rawFps.split('/').map(Number);
    const fps = den && den > 0 ? Math.round((num / den) * 100) / 100 : 25;
    const duration = Number(stream.duration ?? format.duration ?? 6) || 6;
    return {
      duration_sec: Math.max(1, Math.round(duration * 10) / 10),
      width: Number(stream.width) || 1280,
      height: Number(stream.height) || 720,
      fps: fps || 25,
    };
  } catch {
    return { duration_sec: 6, width: 1280, height: 720, fps: 25 };
  }
}

/**
 * Ray-casting point-in-polygon check on normalized [0..1] coordinates.
 */
export function isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function boxIoU(a: BoundingBox, b: BoundingBox): number {
  const xA = Math.max(a.x1, b.x1);
  const yA = Math.max(a.y1, b.y1);
  const xB = Math.min(a.x2, b.x2);
  const yB = Math.min(a.y2, b.y2);
  const interW = Math.max(0, xB - xA);
  const interH = Math.max(0, yB - yA);
  const interArea = interW * interH;
  const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
  const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
  const denom = areaA + areaB - interArea;
  return denom > 0 ? interArea / denom : 0;
}

function boxCenter(b: BoundingBox): Point2D {
  return { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2 };
}

/**
 * Geometric PPE association:
 * - A helmet matches a worker if its center lies within the upper head region
 *   (top 40% of worker height, +/- 15% horizontal margin) or overlaps significantly.
 * - A safety_vest matches a worker if its center lies within the torso band
 *   (18%..75% of worker height) or overlaps the worker torso box.
 */
function associatePpeToPerson(
  personBox: BoundingBox,
  helmets: Array<{ box: BoundingBox; confidence: number }>,
  vests: Array<{ box: BoundingBox; confidence: number }>,
  confidenceThreshold: number,
) {
  const w = personBox.x2 - personBox.x1;
  const h = personBox.y2 - personBox.y1;

  const headRegion: BoundingBox = {
    x1: Math.max(0, personBox.x1 - w * 0.15),
    y1: Math.max(0, personBox.y1 - h * 0.12),
    x2: Math.min(1, personBox.x2 + w * 0.15),
    y2: Math.min(1, personBox.y1 + h * 0.4),
  };

  const torsoRegion: BoundingBox = {
    x1: Math.max(0, personBox.x1 - w * 0.08),
    y1: Math.max(0, personBox.y1 + h * 0.15),
    x2: Math.min(1, personBox.x2 + w * 0.08),
    y2: Math.min(1, personBox.y1 + h * 0.78),
  };

  let bestHelmet: number | null = null;
  for (const hm of helmets) {
    if (hm.confidence < confidenceThreshold) continue;
    const c = boxCenter(hm.box);
    const inHead =
      c.x >= headRegion.x1 && c.x <= headRegion.x2 && c.y >= headRegion.y1 && c.y <= headRegion.y2;
    if (inHead || boxIoU(headRegion, hm.box) > 0.08) {
      bestHelmet = bestHelmet === null ? hm.confidence : Math.max(bestHelmet, hm.confidence);
    }
  }

  let bestVest: number | null = null;
  for (const vs of vests) {
    if (vs.confidence < confidenceThreshold) continue;
    const c = boxCenter(vs.box);
    const inTorso =
      c.x >= torsoRegion.x1 && c.x <= torsoRegion.x2 && c.y >= torsoRegion.y1 && c.y <= torsoRegion.y2;
    if (inTorso || boxIoU(torsoRegion, vs.box) > 0.12) {
      bestVest = bestVest === null ? vs.confidence : Math.max(bestVest, vs.confidence);
    }
  }

  const missing_items: string[] = [];
  if (bestHelmet === null) missing_items.push('helmet');
  if (bestVest === null) missing_items.push('safety_vest');

  return {
    has_helmet: bestHelmet !== null,
    has_vest: bestVest !== null,
    helmet_confidence: bestHelmet,
    vest_confidence: bestVest,
    missing_items,
  };
}

async function detectFrameWithVisionModel(
  framePath: string,
  modelId: string,
): Promise<RawVisionObject[]> {
  const imgBytes = fs.readFileSync(framePath).toString('base64');

  const geminiModel = modelId.includes('neon') ? 'gemini-4-neon' : 'gemini-4-hydrogen';

  const prompt = [
    'Analyze this construction site camera frame for computer vision object detection.',
    'Detect all visible instances of:',
    '1. "person" (full body of each construction worker/person)',
    '2. "helmet" (safety hard hat worn on head)',
    '3. "safety_vest" (high-visibility orange, yellow, or lime reflective vest/jacket)',
    '4. "machinery" (excavators, cranes, loaders, forklifts)',
    'Return normalized bounding boxes [ymin, xmin, ymax, xmax] on a 0 to 1000 integer scale and realistic confidence scores (0.0 to 1.0).',
    'Only report objects clearly visible in the frame. Do not invent objects.',
  ].join(' ');

  const modelsToTry = [geminiModel, 'gemini-3.1-flash-lite'];
  let lastError: unknown;
  let ai: GoogleGenAI | null = null;
  try {
    ai = getGeminiClient();
  } catch {
    ai = null;
  }

  for (let attempt = 0; attempt < 4 && ai; attempt++) {
    const targetModel = attempt < 2 ? modelsToTry[0] : modelsToTry[1];
    try {
      const response = await ai.models.generateContent({
        model: targetModel,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: imgBytes,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          ...(targetModel.startsWith('gemini-4')
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              objects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: {
                      type: Type.STRING,
                      description: 'One of: person, helmet, safety_vest, machinery',
                    },
                    confidence: {
                      type: Type.NUMBER,
                      description: 'Detection confidence between 0.0 and 1.0',
                    },
                    ymin: { type: Type.INTEGER },
                    xmin: { type: Type.INTEGER },
                    ymax: { type: Type.INTEGER },
                    xmax: { type: Type.INTEGER },
                  },
                  required: ['label', 'confidence', 'ymin', 'xmin', 'ymax', 'xmax'],
                },
              },
            },
            required: ['objects'],
          },
        },
      });

      const rawText = (response.text ?? '{"objects":[]}').trim();
      const parsed = JSON.parse(rawText) as { objects?: RawVisionObject[] };
      return (parsed.objects ?? []).filter((obj) =>
        ['person', 'helmet', 'safety_vest', 'machinery'].includes(obj.label),
      );
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (!isTransient || attempt === 3) {
        break;
      }
      const delayMs = 1000 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  const fallbackObjects = await detectFrameWithOpenAICompatible(imgBytes, prompt);
  if (fallbackObjects) {
    return fallbackObjects;
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Vision model request failed. Configure GEMINI_API_KEY or VISION_API_* fallback env vars.');
}

/**
 * Fallback vision provider using any OpenAI-compatible chat-completions API
 * (Groq, OpenRouter, Together, etc.). Enabled when VISION_API_KEY,
 * VISION_API_BASE_URL and VISION_MODEL are all set.
 */
async function detectFrameWithOpenAICompatible(
  imgBytes: string,
  prompt: string,
): Promise<RawVisionObject[] | null> {
  const apiKey = process.env.VISION_API_KEY;
  const baseUrl = process.env.VISION_API_BASE_URL;
  const model = process.env.VISION_MODEL;
  if (!apiKey || !baseUrl || !model) return null;

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 4096,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `${prompt}\nRespond with ONLY a JSON object of the form {"objects":[{"label":"person|helmet|safety_vest|machinery","confidence":0.9,"ymin":0,"xmin":0,"ymax":1000,"xmax":1000}]}. No markdown, no explanation.`,
              },
              {
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${imgBytes}` },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]) as { objects?: RawVisionObject[] };
    const objects = (parsed.objects ?? []).filter((obj) =>
      ['person', 'helmet', 'safety_vest', 'machinery'].includes(obj.label),
    );
    return objects.length > 0 || text.includes('"objects"') ? objects : null;
  } catch {
    return null;
  }
}

function toNormalizedBox(obj: RawVisionObject): BoundingBox {
  const clamp = (v: number) => Math.max(0, Math.min(1, v / 1000));
  const x1 = clamp(obj.xmin);
  const y1 = clamp(obj.ymin);
  const x2 = clamp(obj.xmax);
  const y2 = clamp(obj.ymax);
  return {
    x1: Math.min(x1, x2),
    y1: Math.min(y1, y2),
    x2: Math.max(x1, x2),
    y2: Math.max(y1, y2),
  };
}

function buildDrawboxFilter(
  detections: Detection[],
  videoW: number,
  videoH: number,
  zones: RestrictedZone[],
): string {
  const filters: string[] = [];

  // Draw bounding boxes for restricted zone bounding extents (subtle yellow outline)
  for (const zone of zones.slice(0, 3)) {
    if (zone.polygon_coordinates.length < 3) continue;
    const xs = zone.polygon_coordinates.map((p) => p.x);
    const ys = zone.polygon_coordinates.map((p) => p.y);
    const zx = Math.round(Math.min(...xs) * videoW);
    const zy = Math.round(Math.min(...ys) * videoH);
    const zw = Math.max(10, Math.round((Math.max(...xs) - Math.min(...xs)) * videoW));
    const zh = Math.max(10, Math.round((Math.max(...ys) - Math.min(...ys)) * videoH));
    filters.push(`drawbox=x=${zx}:y=${zy}:w=${zw}:h=${zh}:color=yellow@0.65:t=2`);
  }

  // Draw person detections (limit to 20 filters to keep ffmpeg filtergraph crisp)
  for (const det of detections.filter((d) => d.class_name === 'person').slice(0, 20)) {
    const x = Math.round(det.bounding_box.x1 * videoW);
    const y = Math.round(det.bounding_box.y1 * videoH);
    const w = Math.max(12, Math.round((det.bounding_box.x2 - det.bounding_box.x1) * videoW));
    const h = Math.max(16, Math.round((det.bounding_box.y2 - det.bounding_box.y1) * videoH));
    const hasViolation =
      (det.ppe_status?.missing_items?.length ?? 0) > 0 || Boolean(det.zone_violation);
    const color = hasViolation ? 'red@0.9' : 'lime@0.9';
    const statusLabel = hasViolation
      ? `${det.tracking_id ?? 'WRK'} VIOLATION`
      : `${det.tracking_id ?? 'WRK'} PPE OK`;
    const safeText = statusLabel.replace(/[^A-Za-z0-9 _-]/g, '');
    const tStart = Math.max(0, det.timestamp - 0.6).toFixed(2);
    const tEnd = (det.timestamp + 0.9).toFixed(2);
    filters.push(
      `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${color}:t=3:enable='between(t,${tStart},${tEnd})'`,
    );
    filters.push(
      `drawtext=text='${safeText}':x=${x}:y=${Math.max(8, y - 18)}:fontsize=14:fontcolor=white:box=1:boxcolor=${hasViolation ? 'red@0.75' : 'green@0.75'}:boxborderw=3:enable='between(t,${tStart},${tEnd})'`,
    );
  }

  return filters.join(',');
}

async function saveEvidenceImage(
  framePath: string,
  det: Detection,
  videoW: number,
  videoH: number,
  alertId: string,
): Promise<string> {
  const filename = `evidence_${alertId}.jpg`;
  const outPath = path.resolve(process.cwd(), 'data', 'evidence', filename);
  const x = Math.round(det.bounding_box.x1 * videoW);
  const y = Math.round(det.bounding_box.y1 * videoH);
  const w = Math.max(16, Math.round((det.bounding_box.x2 - det.bounding_box.x1) * videoW));
  const h = Math.max(16, Math.round((det.bounding_box.y2 - det.bounding_box.y1) * videoH));

  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      framePath,
      '-vf',
      `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=red@0.95:t=4`,
      '-q:v',
      '2',
      outPath,
    ]);
    return `/api/evidence/${filename}`;
  } catch {
    fs.copyFileSync(framePath, outPath);
    return `/api/evidence/${filename}`;
  }
}

export async function runRealVideoAnalysis(
  session: MonitoringSession,
  zones: RestrictedZone[],
  emit: ProgressCallback,
): Promise<void> {
  const workDir = path.resolve(process.cwd(), 'outputs', `tmp_frames_${session.id}`);
  fs.mkdirSync(workDir, { recursive: true });

  const inputPath = path.resolve(process.cwd(), session.video_path);
  const isImage = ['.jpg', '.jpeg', '.png', '.webp'].includes(path.extname(inputPath).toLowerCase());

  try {
    db.clearDetectionsForSession(session.id);

    const updatedSession: MonitoringSession = {
      ...session,
      status: 'processing',
      progress: 5,
      error_message: null,
    };
    db.upsertSession(updatedSession);
    emit({
      type: 'analysis:progress',
      sessionId: session.id,
      payload: { progress: 5, status: 'processing', stage: 'Extracting sampled frames' },
    });

    // Extract sampled frames without loading entire video into memory (capped at 4 frames for responsive latency)
    if (isImage) {
      await execFileAsync('ffmpeg', ['-y', '-i', inputPath, '-q:v', '2', path.join(workDir, 'frame_001.jpg')]);
    } else {
      const sampleFps = session.duration_sec <= 4 ? '1' : '0.6';
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        inputPath,
        '-vf',
        `fps=${sampleFps},scale=1280:-2`,
        '-frames:v',
        '4',
        '-q:v',
        '3',
        path.join(workDir, 'frame_%03d.jpg'),
      ]);
    }

    const frameFiles = fs
      .readdirSync(workDir)
      .filter((f) => f.endsWith('.jpg'))
      .sort();

    if (frameFiles.length === 0) {
      throw new Error('No readable video frames could be extracted from the uploaded media.');
    }

    updatedSession.total_frames = frameFiles.length;
    db.upsertSession(updatedSession);

    const tracks: TrackState[] = [];
    let nextTrackNum = 1;
    const allDetections: Detection[] = [];
    const createdAlerts: HazardAlert[] = [];
    const alertedTrackViolations = new Set<string>();

    for (let idx = 0; idx < frameFiles.length; idx++) {
      const framePath = path.join(workDir, frameFiles[idx]);
      const timestampSec = isImage ? 0 : Math.round((idx / Math.max(1, frameFiles.length - 1)) * session.duration_sec * 10) / 10;

      const rawObjects = await detectFrameWithVisionModel(framePath, session.model_id);
      const persons = rawObjects
        .filter((o) => o.label === 'person' && o.confidence >= session.confidence_threshold)
        .map((o) => ({ box: toNormalizedBox(o), confidence: o.confidence }));
      const helmets = rawObjects
        .filter((o) => o.label === 'helmet')
        .map((o) => ({ box: toNormalizedBox(o), confidence: o.confidence }));
      const vests = rawObjects
        .filter((o) => o.label === 'safety_vest')
        .map((o) => ({ box: toNormalizedBox(o), confidence: o.confidence }));
      const machinery = rawObjects
        .filter((o) => o.label === 'machinery' && o.confidence >= session.confidence_threshold)
        .map((o) => ({ box: toNormalizedBox(o), confidence: o.confidence }));

      const frameDetections: Detection[] = [];

      // Persist raw PPE & machinery detections for transparency
      for (const hm of helmets) {
        if (hm.confidence < session.confidence_threshold) continue;
        frameDetections.push({
          id: `det-${session.id}-${idx}-hm-${frameDetections.length}`,
          session_id: session.id,
          frame_index: idx + 1,
          class_name: 'helmet',
          confidence: Math.round(hm.confidence * 100) / 100,
          bounding_box: hm.box,
          timestamp: timestampSec,
          tracking_id: null,
          mode: 'real',
        });
      }
      for (const vs of vests) {
        if (vs.confidence < session.confidence_threshold) continue;
        frameDetections.push({
          id: `det-${session.id}-${idx}-vs-${frameDetections.length}`,
          session_id: session.id,
          frame_index: idx + 1,
          class_name: 'safety_vest',
          confidence: Math.round(vs.confidence * 100) / 100,
          bounding_box: vs.box,
          timestamp: timestampSec,
          tracking_id: null,
          mode: 'real',
        });
      }
      for (const mc of machinery) {
        frameDetections.push({
          id: `det-${session.id}-${idx}-mc-${frameDetections.length}`,
          session_id: session.id,
          frame_index: idx + 1,
          class_name: 'machinery',
          confidence: Math.round(mc.confidence * 100) / 100,
          bounding_box: mc.box,
          timestamp: timestampSec,
          tracking_id: null,
          mode: 'real',
        });
      }

      // Associate PPE + track workers + check restricted zones
      for (const p of persons) {
        // IoU + centroid multi-frame tracker
        let matchedTrack: TrackState | undefined;
        let bestScore = 0;
        const pCenter = boxCenter(p.box);

        for (const tr of tracks) {
          if (idx - tr.lastFrame > 2) continue;
          const iou = boxIoU(tr.lastBox, p.box);
          const trC = boxCenter(tr.lastBox);
          const dist = Math.hypot(pCenter.x - trC.x, pCenter.y - trC.y);
          const matchScore = iou * 0.7 + Math.max(0, 1 - dist * 4) * 0.3;
          if (matchScore > 0.28 && matchScore > bestScore) {
            bestScore = matchScore;
            matchedTrack = tr;
          }
        }

        if (!matchedTrack) {
          matchedTrack = {
            trackingId: `TRK-${String(nextTrackNum++).padStart(3, '0')}`,
            lastBox: p.box,
            lastFrame: idx,
          };
          tracks.push(matchedTrack);
        } else {
          matchedTrack.lastBox = p.box;
          matchedTrack.lastFrame = idx;
        }

        const ppe = associatePpeToPerson(p.box, helmets, vests, session.confidence_threshold);

        // Ground-contact point (center-bottom of worker bounding box)
        const groundPoint: Point2D = {
          x: (p.box.x1 + p.box.x2) / 2,
          y: p.box.y2,
        };
        const violatedZone = zones.find((z) => isPointInPolygon(groundPoint, z.polygon_coordinates));

        // Near machinery check
        const nearMachinery = machinery.some((m) => boxIoU(p.box, m.box) > 0.04);

        // Only treat missing PPE as confirmed violation if person confidence exceeds threshold + 0.05 safety margin
        const confirmedWorker = p.confidence >= Math.min(0.95, session.confidence_threshold + 0.05);
        const missingHelmet = confirmedWorker && !ppe.has_helmet;
        const missingVest = confirmedWorker && !ppe.has_vest;

        const risk = calculateWorkerRiskScore({
          missingHelmet,
          missingVest,
          inRestrictedZone: Boolean(violatedZone),
          nearMachinery,
        });

        const det: Detection = {
          id: `det-${session.id}-${idx}-p-${matchedTrack.trackingId}`,
          session_id: session.id,
          frame_index: idx + 1,
          class_name: 'person',
          confidence: Math.round(p.confidence * 100) / 100,
          bounding_box: p.box,
          timestamp: timestampSec,
          tracking_id: matchedTrack.trackingId,
          ppe_status: ppe,
          zone_violation: violatedZone ? violatedZone.zone_name : null,
          risk_score: risk.score,
          mode: 'real',
        };
        frameDetections.push(det);

        // Emit deduplicated HazardAlert per worker+category
        if (risk.categories.length > 0) {
          const primaryCategory =
            risk.categories.length > 1 ? 'multiple_violations' : risk.categories[0];
          const dedupeKey = `${matchedTrack.trackingId}:${primaryCategory}`;
          if (!alertedTrackViolations.has(dedupeKey)) {
            alertedTrackViolations.add(dedupeKey);
            const alertId = `ALT-${Date.now().toString(36).toUpperCase()}-${createdAlerts.length + 1}`;
            const evidencePath = await saveEvidenceImage(
              framePath,
              det,
              session.width,
              session.height,
              alertId,
            );
            const parts: string[] = [];
            if (missingHelmet) parts.push('missing safety helmet');
            if (missingVest) parts.push('missing reflective vest');
            if (violatedZone) parts.push(`entered restricted zone "${violatedZone.zone_name}"`);
            if (nearMachinery) parts.push('unsafe machinery proximity');

            const alert: HazardAlert = {
              id: alertId,
              session_id: session.id,
              site_id: session.site_id,
              category: primaryCategory,
              severity: violatedZone?.severity === 'CRITICAL' ? 'CRITICAL' : risk.severity,
              description: `Worker ${matchedTrack.trackingId} detected with ${parts.join(', ')} at ${timestampSec.toFixed(1)}s.`,
              evidence_path: evidencePath,
              timestamp: timestampSec,
              status: 'new',
              worker_tracking_id: matchedTrack.trackingId,
              confidence: det.confidence,
              camera_source: session.original_name,
              risk_points: risk.score,
              ai_explanation: null,
              mode: 'real',
              created_at: new Date().toISOString(),
            };
            db.addAlert(alert);
            createdAlerts.push(alert);
            emit({
              type: 'analysis:alert',
              sessionId: session.id,
              payload: { alert },
            });
          }
        }
      }

      allDetections.push(...frameDetections);
      db.addDetections(frameDetections);

      const pct = Math.round(15 + ((idx + 1) / frameFiles.length) * 65);
      updatedSession.frames_processed = idx + 1;
      updatedSession.progress = pct;
      db.upsertSession(updatedSession);

      emit({
        type: 'analysis:progress',
        sessionId: session.id,
        payload: {
          progress: pct,
          frames_processed: idx + 1,
          total_frames: frameFiles.length,
          stage: `Processed frame ${idx + 1} of ${frameFiles.length}`,
        },
      });
      emit({
        type: 'analysis:detection',
        sessionId: session.id,
        payload: { frameIndex: idx + 1, detections: frameDetections },
      });
    }

    // Generate annotated output video (or image) using ffmpeg drawbox/drawtext
    emit({
      type: 'analysis:progress',
      sessionId: session.id,
      payload: { progress: 88, stage: 'Rendering annotated video output' },
    });

    const outputFilename = isImage ? `annotated_${session.id}.jpg` : `annotated_${session.id}.mp4`;
    const outputRelPath = path.join('outputs', outputFilename);
    const outputAbsPath = path.resolve(process.cwd(), outputRelPath);
    const vfFilter = buildDrawboxFilter(allDetections, session.width, session.height, zones);

    if (vfFilter.length > 0) {
      try {
        if (isImage) {
          await execFileAsync('ffmpeg', ['-y', '-i', inputPath, '-vf', vfFilter, '-q:v', '2', outputAbsPath]);
        } else {
          await execFileAsync('ffmpeg', [
            '-y',
            '-i',
            inputPath,
            '-vf',
            vfFilter,
            '-c:v',
            'libx264',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            outputAbsPath,
          ]);
        }
      } catch {
        fs.copyFileSync(inputPath, outputAbsPath);
      }
    } else {
      fs.copyFileSync(inputPath, outputAbsPath);
    }

    // Summarize worker compliance across unique tracking IDs
    const personDets = allDetections.filter((d) => d.class_name === 'person');
    const byTrack = new Map<string, Detection[]>();
    for (const d of personDets) {
      const tid = d.tracking_id ?? d.id;
      const list = byTrack.get(tid) ?? [];
      list.push(d);
      byTrack.set(tid, list);
    }

    const totalWorkers = byTrack.size;
    let compliantWorkers = 0;
    let maxRisk = 0;
    for (const list of byTrack.values()) {
      const hadViolation = list.some(
        (d) => (d.ppe_status?.missing_items?.length ?? 0) > 0 || Boolean(d.zone_violation),
      );
      if (!hadViolation) compliantWorkers++;
      for (const d of list) {
        maxRisk = Math.max(maxRisk, d.risk_score ?? 0);
      }
    }

    const complianceRate = totalWorkers > 0 ? Math.round((compliantWorkers / totalWorkers) * 100) : 100;
    const criticalAlerts = createdAlerts.filter((a) => a.severity === 'CRITICAL').length;
    const riskLevel =
      maxRisk >= 75 ? 'CRITICAL' : maxRisk >= 50 ? 'HIGH' : maxRisk >= 25 ? 'MEDIUM' : 'LOW';

    const finalSession: MonitoringSession = {
      ...updatedSession,
      status: 'completed',
      end_time: new Date().toISOString(),
      progress: 100,
      output_video_path: outputRelPath,
      summary: {
        workers_detected: totalWorkers,
        compliant_workers: compliantWorkers,
        ppe_compliance_rate: complianceRate,
        total_violations: createdAlerts.length,
        critical_alerts: criticalAlerts,
        risk_score: maxRisk,
        risk_level: riskLevel,
      },
    };
    db.upsertSession(finalSession);

    emit({
      type: 'analysis:complete',
      sessionId: session.id,
      payload: { session: finalSession, alertsCount: createdAlerts.length },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Video analysis failed';
    const failedSession: MonitoringSession = {
      ...session,
      status: 'failed',
      end_time: new Date().toISOString(),
      error_message: message,
    };
    db.upsertSession(failedSession);
    emit({
      type: 'analysis:error',
      sessionId: session.id,
      payload: { error: message },
    });
  } finally {
    if (fs.existsSync(workDir)) {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }
}

export async function runDemoPlaybackAnalysis(
  session: MonitoringSession,
  emit: ProgressCallback,
): Promise<void> {
  const updated: MonitoringSession = {
    ...session,
    status: 'processing',
    progress: 15,
    mode: 'demo',
    error_message: null,
  };
  db.upsertSession(updated);

  const steps = [
    { progress: 30, stage: '[DEMO MODE] Reading sample frames from Sample_Deck_CAM02.mp4' },
    { progress: 55, stage: '[DEMO MODE] Mapping pre-generated PPE detections to worker tracks' },
    { progress: 80, stage: '[DEMO MODE] Checking ground-contact points against restricted polygons' },
    { progress: 100, stage: '[DEMO MODE] Sample analysis complete' },
  ];

  for (const step of steps) {
    await new Promise((r) => setTimeout(r, 450));
    updated.progress = step.progress;
    if (step.progress === 100) {
      updated.status = 'completed';
      updated.end_time = new Date().toISOString();
      updated.frames_processed = updated.total_frames;
    }
    db.upsertSession(updated);
    emit({
      type: step.progress === 100 ? 'analysis:complete' : 'analysis:progress',
      sessionId: session.id,
      payload: { ...step, session: updated },
    });
  }
}

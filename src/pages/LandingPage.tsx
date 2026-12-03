import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileText,
  HardHat,
  Layers,
  MapPin,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { SiteImage } from '../components/SeverityText';
import { SiteTwin3D } from '../components/spatial/SiteTwin3D';
import type { WorkspacePage } from '../layouts/WorkspaceLayout';
import type { HazardAlert, RestrictedZone, Site, WorkerRecord } from '../types/siteguard';

interface LandingPageProps {
  onOpenWorkspace: (page: WorkspacePage, mode?: 'real' | 'demo') => void;
}

const PREVIEW_SITE: Site = {
  id: 'preview-north-tower',
  site_name: 'North Tower Structural Zone',
  location: 'Sector 4 · Main Crane Bay',
  description: 'Interactive 3D Digital Twin demonstration',
  preview_image: '/src/assets/images/hero_site_monitoring_1796224178870.jpg',
  created_at: '2026-12-02T00:00:00Z',
};

const PREVIEW_ZONES: RestrictedZone[] = [
  {
    id: 'preview-zone-1',
    site_id: 'preview-north-tower',
    zone_name: 'Crane Swing Exclusion',
    polygon_coordinates: [
      { x: 0.14, y: 0.16 },
      { x: 0.44, y: 0.16 },
      { x: 0.44, y: 0.48 },
      { x: 0.14, y: 0.48 },
    ],
    severity: 'CRITICAL',
    image_source: '/src/assets/images/zone_hoist_bay_1796234535312.jpg',
    created_at: '2026-12-02T00:00:00Z',
  },
];

const PREVIEW_WORKERS: WorkerRecord[] = [
  {
    tracking_id: 'TRK-01',
    session_id: 'preview',
    site_id: 'preview-north-tower',
    compliance_status: 'compliant',
    has_helmet: true,
    has_vest: true,
    confidence: 0.94,
    last_detection_timestamp: 1.5,
    last_seen_at: '2026-12-02T00:00:00Z',
    associated_violations: 0,
    zone_intrusion: false,
    mode: 'demo',
  },
  {
    tracking_id: 'TRK-02',
    session_id: 'preview',
    site_id: 'preview-north-tower',
    compliance_status: 'partial',
    has_helmet: false,
    has_vest: true,
    confidence: 0.89,
    last_detection_timestamp: 2.0,
    last_seen_at: '2026-12-02T00:00:00Z',
    associated_violations: 1,
    zone_intrusion: false,
    mode: 'demo',
  },
  {
    tracking_id: 'TRK-03',
    session_id: 'preview',
    site_id: 'preview-north-tower',
    compliance_status: 'non_compliant',
    has_helmet: true,
    has_vest: false,
    confidence: 0.91,
    last_detection_timestamp: 3.0,
    last_seen_at: '2026-12-02T00:00:00Z',
    associated_violations: 1,
    zone_intrusion: true,
    mode: 'demo',
  },
];

const PREVIEW_ALERTS: HazardAlert[] = [
  {
    id: 'ALT-PRV-01',
    session_id: 'preview',
    site_id: 'preview-north-tower',
    category: 'restricted_zone_entry',
    severity: 'CRITICAL',
    status: 'new',
    description: 'Worker entered Crane Swing Exclusion perimeter without clearance.',
    timestamp: 3.0,
    worker_tracking_id: 'TRK-03',
    camera_source: 'CAM-03 · Crane Yard',
    confidence: 0.91,
    risk_points: 60,
    evidence_path: '/src/assets/images/alert_evidence_beam_1796234535710.jpg',
    created_at: '2026-12-02T00:00:00Z',
    mode: 'demo',
  },
];

export function LandingPage({ onOpenWorkspace }: LandingPageProps) {
  const [heroOverlay, setHeroOverlay] = useState(true);

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F4F5F7]">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0B0D11]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            SITEGUARD
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#challenges" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Challenges
            </a>
            <a href="#digital-twin" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              3D Twin
            </a>
            <a href="#vision-studio" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Vision Studio
            </a>
            <a href="#intelligence" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Intelligence
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenWorkspace('dashboard', 'demo')}
              className="px-4 py-2 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Open Command Center
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* 1. Editorial Hero Section (Midnight Charcoal) */}
        <section className="max-w-7xl mx-auto px-6 pt-14 pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#D9F3F0] mb-4">
                Intelligent Construction Operations
              </p>
              <h1
                className="font-display font-bold tracking-tight text-white leading-[1.02] mb-6"
                style={{
                  fontSize: 'clamp(2.5rem, 4.4vw, 4rem)',
                  textWrap: 'balance',
                }}
              >
                SAFETY IS NOT A GUESSING GAME.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed mb-8">
                See every risk. Understand every hazard. Protect every worker.
              </p>

              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('monitoring', 'real')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[14px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Start Video Analysis
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('dashboard', 'demo')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[14px] bg-[#11141B] hover:bg-[#1a1f29] text-white border border-white/12 text-sm font-medium transition-colors whitespace-nowrap"
                >
                  Explore 3D Command Center
                </button>
              </div>
            </div>

            {/* Hero Spatial Vision Preview */}
            <div className="lg:col-span-7 relative spatial-surface overflow-hidden min-h-[380px]">
              <SiteImage
                src="/src/assets/images/hero_site_monitoring_1796224178870.jpg"
                alt="Elevated construction site monitored with AI PPE detection overlays"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-transparent to-[#0B0D11]/35" />

              {heroOverlay && (
                <svg
                  viewBox="0 0 1000 560"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <rect
                    x="460"
                    y="340"
                    width="52"
                    height="115"
                    rx="6"
                    fill="none"
                    stroke="#C8FF45"
                    strokeWidth="2.5"
                  />
                  <rect x="460" y="314" width="120" height="22" rx="4" fill="#C8FF45" />
                  <text x="467" y="329" fill="#0B0D11" fontSize="12" fontWeight="700">
                    TRK-01 · PPE OK
                  </text>

                  <rect
                    x="655"
                    y="355"
                    width="55"
                    height="125"
                    rx="6"
                    fill="none"
                    stroke="#FF4F5E"
                    strokeWidth="2.5"
                  />
                  <rect x="655" y="329" width="145" height="22" rx="4" fill="#FF4F5E" />
                  <text x="662" y="344" fill="#FFFFFF" fontSize="12" fontWeight="700">
                    TRK-04 · NO HELMET
                  </text>

                  <polygon
                    points="370,290 570,290 590,460 350,460"
                    fill="rgba(245, 158, 11, 0.1)"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeDasharray="8 5"
                  />
                </svg>
              )}

              <div className="absolute top-4 right-4">
                <button
                  type="button"
                  onClick={() => setHeroOverlay((v) => !v)}
                  className="px-3.5 py-1.5 rounded-[10px] bg-[#0B0D11]/90 border border-white/15 text-xs font-medium text-white hover:border-[#C8FF45]/60 transition-colors"
                >
                  {heroOverlay ? 'Hide AI Overlay' : 'Show AI Overlay'}
                </button>
              </div>

              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="bg-[#0B0D11]/90 border border-white/12 rounded-[10px] px-3 py-1.5 text-slate-200">
                  Sector 4 · Steel Erection Deck · Illustrative Sample Overlay
                </span>
                <span className="bg-[#0B0D11]/90 border border-white/12 rounded-[10px] px-3 py-1.5 font-mono text-[#D9F3F0]">
                  Helmet · Vest · Restricted Zone
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Warm Off-White Editorial Section: Site Risk Reality */}
        <section id="challenges" className="editorial-paper border-y border-[#E5E3DC]">
          <div className="max-w-7xl mx-auto px-6 py-20">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
            >
              <div className="lg:col-span-4 space-y-3">
                <p className="text-xs font-medium text-neutral-500">01. Field Visibility Gap</p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#11141B] leading-tight">
                  Why Periodic Walkthroughs Miss Live Site Hazards
                </h2>
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-8">
                <div className="border-t border-[#E5E3DC] pt-5">
                  <h3 className="font-display text-base font-semibold text-[#11141B] mb-1.5">
                    PPE Compliance Drift
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Workers remove hard hats or high-visibility vests between manual checks near elevated decks and rebar corridors.
                  </p>
                </div>
                <div className="border-t border-[#E5E3DC] pt-5">
                  <h3 className="font-display text-base font-semibold text-[#11141B] mb-1.5">
                    Restricted Zone Intrusions
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Ground personnel step inside crane swing radii and active trench perimeters without immediate supervisor warning.
                  </p>
                </div>
                <div className="border-t border-[#E5E3DC] pt-5">
                  <h3 className="font-display text-base font-semibold text-[#11141B] mb-1.5">
                    Unreviewed Camera Footage
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Hours of jobsite video remain unanalyzed until after an incident occurs, leaving near-misses undocumented.
                  </p>
                </div>
                <div className="border-t border-[#E5E3DC] pt-5">
                  <h3 className="font-display text-base font-semibold text-[#11141B] mb-1.5">
                    Slow Audit Reporting
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Assembling timestamped violation logs, snapshots, and stakeholder PDF summaries manually takes hours every week.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 3. Interactive 3D Isometric Digital Twin Showcase */}
        <section id="digital-twin" className="max-w-7xl mx-auto px-6 py-20 space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35 }}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-6"
          >
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-medium text-[#C8FF45]">02. Interactive 3D Digital Twin</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Every Worker, Camera & Hazard Placed in Spatial 3D
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Orbit the isometric jobsite model below, switch camera presets, toggle exclusion zones, and click any crane, excavator, camera tower, or worker track to inspect live attributes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenWorkspace('dashboard', 'demo')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#11141B] hover:bg-[#1a1f29] border border-white/12 text-xs font-medium text-white transition-colors self-start whitespace-nowrap"
            >
              Launch Full Command Center
              <ArrowRight className="h-3.5 w-3.5 text-[#C8FF45]" />
            </button>
          </motion.div>

          <SiteTwin3D
            site={PREVIEW_SITE}
            zones={PREVIEW_ZONES}
            workers={PREVIEW_WORKERS}
            alerts={PREVIEW_ALERTS}
            heightClass="h-[460px] sm:h-[520px]"
            onSelectCamera={() => onOpenWorkspace('monitoring', 'demo')}
          />
        </section>

        {/* 4. Warm Paper Editorial Section: Vision Studio & Intelligence */}
        <section id="vision-studio" className="editorial-paper border-y border-[#E5E3DC]">
          <div className="max-w-7xl mx-auto px-6 py-20 space-y-16">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
            >
              <div className="lg:col-span-6 editorial-surface overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E5E3DC] flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-[#11141B]">
                    VISION STUDIO · DECK CAM 02
                  </span>
                  <span className="font-medium text-teal-700">3 Workers Tracked · PPE Verified</span>
                </div>
                <div className="relative aspect-video">
                  <SiteImage
                    src="/src/assets/images/vision_deck_camera_1796234534601.jpg"
                    alt="Construction deck camera view showing tracked workers on rebar slab"
                    className="w-full h-full object-cover"
                  />
                  <svg
                    viewBox="0 0 1000 560"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <rect
                      x="355"
                      y="215"
                      width="75"
                      height="155"
                      rx="6"
                      fill="none"
                      stroke="#C8FF45"
                      strokeWidth="2.5"
                    />
                    <rect x="355" y="189" width="126" height="22" rx="4" fill="#C8FF45" />
                    <text x="362" y="204" fill="#0B0D11" fontSize="12" fontWeight="700">
                      TRK-01 · PPE OK
                    </text>
                    <rect
                      x="738"
                      y="198"
                      width="52"
                      height="118"
                      rx="6"
                      fill="none"
                      stroke="#C8FF45"
                      strokeWidth="2.5"
                    />
                    <rect
                      x="655"
                      y="345"
                      width="130"
                      height="155"
                      rx="6"
                      fill="none"
                      stroke="#5EEAD4"
                      strokeWidth="2.5"
                    />
                  </svg>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-6">
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-neutral-500">03. Vision Studio Pipeline</p>
                  <h2 className="font-display text-3xl font-bold text-[#11141B] tracking-tight">
                    Real Frame Sampling, Geometric PPE Matching & Annotated Exports
                  </h2>
                  <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
                    Upload MP4, AVI, MOV, WebM, or still frames. Detections are filtered by your confidence threshold, geometrically associated to each tracked worker, tested against restricted polygon coordinates, and rendered into annotated MP4/JPEG deliverables.
                  </p>
                </div>

                <div className="space-y-3 text-sm text-neutral-700">
                  <div className="flex items-start gap-3">
                    <Eye className="h-4 w-4 text-[#11141B] mt-1 shrink-0" />
                    <span>Confidence gating prevents low-certainty detections from causing alert fatigue.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <HardHat className="h-4 w-4 text-[#11141B] mt-1 shrink-0" />
                    <span>Session-scoped tracking IDs monitor PPE without personal facial recognition.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <FileText className="h-4 w-4 text-[#11141B] mt-1 shrink-0" />
                    <span>Export downloadable annotated video, CSV datasets, and PDF compliance audits.</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenWorkspace('monitoring', 'real')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#11141B] hover:bg-neutral-800 text-white text-xs font-semibold transition-colors"
                >
                  Open Vision Studio
                  <ArrowRight className="h-3.5 w-3.5 text-[#C8FF45]" />
                </button>
              </div>
            </motion.div>

            {/* 5. Asymmetric Capability Grid with Distinct Visual Frames */}
            <div id="intelligence" className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-[#E5E3DC]">
              <div className="editorial-surface overflow-hidden">
                <div className="aspect-[16/9] overflow-hidden border-b border-[#E5E3DC]">
                  <SiteImage
                    src="/src/assets/images/zone_trench_perimeter_1796234535200.jpg"
                    alt="Excavation trench restricted zone perimeter"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#11141B]" />
                    <h3 className="font-display text-lg font-semibold text-[#11141B]">
                      Zone Designer
                    </h3>
                  </div>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Draw multi-vertex restricted perimeters over site feeds, toggle camera FOV cones, and test worker ground coordinates.
                  </p>
                </div>
              </div>

              <div className="editorial-surface overflow-hidden">
                <div className="aspect-[16/9] overflow-hidden border-b border-[#E5E3DC]">
                  <SiteImage
                    src="/src/assets/images/ppe_inspection_closeup_1796224180643.jpg"
                    alt="Close-up PPE compliance verification on active deck"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-[#FF4F5E]" />
                    <h3 className="font-display text-lg font-semibold text-[#11141B]">
                      Incident Center
                    </h3>
                  </div>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Review large frame evidence thumbnails, filter by severity or status, and resolve violations in real time via WebSocket.
                  </p>
                </div>
              </div>

              <div className="editorial-surface overflow-hidden">
                <div className="aspect-[16/9] overflow-hidden border-b border-[#E5E3DC]">
                  <SiteImage
                    src="/src/assets/images/site_aerial_perimeter_1796224180162.jpg"
                    alt="Aerial construction perimeter logistics corridor"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-teal-700" />
                    <h3 className="font-display text-lg font-semibold text-[#11141B]">
                      Transparent Risk Scoring
                    </h3>
                  </div>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Prototype prioritization weights (helmet +30, vest +20, zone entry +40) drive clear LOW to CRITICAL triage and PDF reports.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Final CTA (Midnight Charcoal) */}
        <section className="max-w-7xl mx-auto px-6 py-20">
          <div className="spatial-surface p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Operate the 2026 Spatial Safety Command Center
              </h2>
              <p className="text-sm text-slate-300">
                Explore Demo Mode sample operations immediately or upload construction footage into the Real Analysis vision pipeline.
              </p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C8FF45]" />
                  Real & Demo Data Strictly Isolated
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C8FF45]" />
                  Python FastAPI + YOLO Backend Included
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenWorkspace('dashboard', 'demo')}
              className="px-5 py-3 rounded-[14px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Open Command Center
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/8 bg-[#0B0D11]">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#C8FF45]" />
            <span className="font-display font-semibold text-white">SITEGUARD AI</span>
            <span aria-hidden="true">·</span>
            <span>LaunchPad Hacks 2026</span>
          </div>
          <p className="text-xs text-slate-500">
            Visual monitoring supports safety supervision and does not guarantee accident prevention.
          </p>
        </div>
      </footer>
    </div>
  );
}

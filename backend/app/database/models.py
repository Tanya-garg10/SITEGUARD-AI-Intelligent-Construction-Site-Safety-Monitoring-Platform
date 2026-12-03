from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id = Column(String(64), primary_key=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, nullable=False, index=True)
    role = Column(String(40), nullable=False, default="safety_officer")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Site(Base):
    __tablename__ = "sites"
    id = Column(String(64), primary_key=True)
    site_name = Column(String(160), nullable=False)
    location = Column(String(160), nullable=False)
    description = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    sessions = relationship("MonitoringSession", back_populates="site")
    zones = relationship("RestrictedZone", back_populates="site")


class MonitoringSession(Base):
    __tablename__ = "monitoring_sessions"
    id = Column(String(64), primary_key=True)
    site_id = Column(String(64), ForeignKey("sites.id"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    start_time = Column(DateTime(timezone=True), default=utcnow)
    end_time = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(32), nullable=False, default="uploaded", index=True)
    mode = Column(String(16), nullable=False, default="real", index=True)
    video_path = Column(String(512), nullable=False)
    output_video_path = Column(String(512), nullable=True)
    progress = Column(Integer, default=0)

    site = relationship("Site", back_populates="sessions")
    detections = relationship("Detection", back_populates="session", cascade="all, delete-orphan")
    alerts = relationship("HazardAlert", back_populates="session", cascade="all, delete-orphan")


class Detection(Base):
    __tablename__ = "detections"
    id = Column(String(64), primary_key=True)
    session_id = Column(String(64), ForeignKey("monitoring_sessions.id"), nullable=False, index=True)
    class_name = Column(String(64), nullable=False, index=True)
    confidence = Column(Float, nullable=False)
    bounding_box = Column(JSON, nullable=False)
    timestamp = Column(Float, nullable=False)
    tracking_id = Column(String(32), nullable=True, index=True)

    session = relationship("MonitoringSession", back_populates="detections")

    __table_args__ = (Index("ix_detections_session_track", "session_id", "tracking_id"),)


class HazardAlert(Base):
    __tablename__ = "hazard_alerts"
    id = Column(String(64), primary_key=True)
    session_id = Column(String(64), ForeignKey("monitoring_sessions.id"), nullable=False, index=True)
    category = Column(String(64), nullable=False, index=True)
    severity = Column(String(24), nullable=False, index=True)
    description = Column(Text, nullable=False)
    evidence_path = Column(String(512), nullable=True)
    timestamp = Column(Float, nullable=False)
    status = Column(String(24), nullable=False, default="new", index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    session = relationship("MonitoringSession", back_populates="alerts")


class RestrictedZone(Base):
    __tablename__ = "restricted_zones"
    id = Column(String(64), primary_key=True)
    site_id = Column(String(64), ForeignKey("sites.id"), nullable=False, index=True)
    zone_name = Column(String(160), nullable=False)
    polygon_coordinates = Column(JSON, nullable=False)
    severity = Column(String(24), nullable=False, default="HIGH")

    site = relationship("Site", back_populates="zones")


class Report(Base):
    __tablename__ = "reports"
    id = Column(String(64), primary_key=True)
    site_id = Column(String(64), ForeignKey("sites.id"), nullable=False, index=True)
    session_id = Column(String(64), ForeignKey("monitoring_sessions.id"), nullable=True)
    report_path = Column(String(512), nullable=False)
    generated_at = Column(DateTime(timezone=True), default=utcnow)

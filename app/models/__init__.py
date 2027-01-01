# Import all models so Alembic can discover them. Preserve any existing imports.
from app.models.core import User, Resume, ProcessingJob, OutboxEvent
from app.models.career import CareerProfile, Experience, Education, Certification, Project, Skill, UserSkill, ResumeExtraction, CareerFactEvidence

from app.models.learning import LearningSession
from app.models.companion import CompanionConversation, CompanionMessage

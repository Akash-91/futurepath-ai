from celery import Celery
from .config import settings

celery_app = Celery("futurepath_ai", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_track_started=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_soft_time_limit=1440,
    task_time_limit=1500,
    timezone="UTC",
    broker_connection_retry_on_startup=True,
    broker_transport_options={"visibility_timeout": 3600},
    beat_schedule={
        "dispatch-transactional-outbox": {
            "task": "app.tasks.dispatch_outbox",
            "schedule": 15.0,
        },
        "recover-stale-processing-jobs": {
            "task": "app.tasks.recover_processing_jobs",
            "schedule": 60.0,
        },
    },
)

celery_app.autodiscover_tasks(["app"])

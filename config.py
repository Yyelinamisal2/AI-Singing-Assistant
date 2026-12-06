import os


class Config:
    SECRET_KEY = os.environ.get("FLASK_SECRET_KEY") or os.urandom(32).hex()
    DATABASE_PATH = os.path.join(os.path.dirname(__file__), "vocal_assistant.db")
    UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), "uploads")
    REPORT_FOLDER = os.path.join(os.path.dirname(__file__), "reports")
    MAX_CONTENT_LENGTH = 20 * 1024 * 1024  # 20 MB limit
    ALLOWED_EXTENSIONS = {"wav", "mp3", "ogg", "webm", "m4a", "flac"}

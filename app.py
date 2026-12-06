import os
from functools import wraps
from flask import Flask, jsonify, request, send_file, session
from werkzeug.utils import secure_filename
from reportlab.pdfgen import canvas

from config import Config
from database import authenticate_user, create_user, get_connection, init_db, save_analysis
from audio_analyzer import analyze_vocal_audio

app = Flask(__name__)
app.config.from_object(Config)
os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)
os.makedirs(app.config["REPORT_FOLDER"], exist_ok=True)
init_db(app.config["DATABASE_PATH"])


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Authentication required"}), 401
        return fn(*args, **kwargs)
    return wrapper


@app.post("/api/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if len(name) < 2 or "@" not in email or len(password) < 8:
        return jsonify({"error": "Invalid registration fields"}), 400
    try:
        user_id = create_user(app.config["DATABASE_PATH"], name, email, password)
        session["user_id"] = user_id
        return jsonify({"user_id": user_id, "name": name, "email": email}), 201
    except Exception:
        return jsonify({"error": "Email already registered"}), 409


@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    user = authenticate_user(app.config["DATABASE_PATH"], data.get("email", ""), data.get("password", ""))
    if not user:
        return jsonify({"error": "Invalid email or password"}), 401
    session["user_id"] = user["id"]
    return jsonify({"user_id": user["id"], "name": user["name"], "email": user["email"]})


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.post("/api/analyze")
@login_required
def analyze():
    if "audio" not in request.files:
        return jsonify({"error": "No audio file uploaded"}), 400
    file = request.files["audio"]
    filename = secure_filename(file.filename or "recording.webm")
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in app.config["ALLOWED_EXTENSIONS"]:
        return jsonify({"error": "Unsupported audio format"}), 400

    save_path = os.path.join(app.config["UPLOAD_FOLDER"], filename)
    file.save(save_path)
    try:
        result = analyze_vocal_audio(save_path)
        title = (request.form.get("title") or filename).strip()[:80]
        analysis_id = save_analysis(app.config["DATABASE_PATH"], session["user_id"], title, result)
        return jsonify({"analysis_id": analysis_id, **result}), 201
    except ValueError as err:
        return jsonify({"error": str(err)}), 422
    finally:
        if os.path.exists(save_path):
            os.remove(save_path)


@app.get("/api/reports/<int:analysis_id>/pdf")
@login_required
def export_pdf(analysis_id: int):
    with get_connection(app.config["DATABASE_PATH"]) as conn:
        row = conn.execute(
            "SELECT * FROM singing_analyses WHERE id = ? AND user_id = ?",
            (analysis_id, session["user_id"]),
        ).fetchone()
    if not row:
        return jsonify({"error": "Analysis not found"}), 404

    pdf_path = os.path.join(app.config["REPORT_FOLDER"], f"report_{analysis_id}.pdf")
    c = canvas.Canvas(pdf_path)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, 780, "AI Singing Assistant - Vocal Report")
    c.setFont("Helvetica", 11)
    c.drawString(50, 750, f"Title: {row['title']}")
    c.drawString(50, 730, f"Overall Score: {row['overall_score']}/100")
    c.drawString(50, 710, f"Pitch Consistency: {row['pitch_consistency_score']}/100")
    c.drawString(50, 690, f"Estimated Vocal Range: {row['vocal_range']}")
    c.drawString(50, 660, "Note: Scores are approximate indicators for daily practice.")
    c.save()
    return send_file(pdf_path, as_attachment=True, download_name=f"vocal-report-{analysis_id}.pdf")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)

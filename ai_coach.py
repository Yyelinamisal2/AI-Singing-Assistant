def generate_coach_feedback(metrics: dict) -> dict:
    strengths = []
    improvements = []
    suggestions = []

    pitch_score = metrics["pitch_consistency_score"]
    stability_score = metrics["stability_score"]
    avg_db = metrics["avg_rms_db"]

    if pitch_score >= 80:
        strengths.append("Great job! Your pitch is relatively stable. Continue practising to maintain consistency.")
    elif pitch_score >= 60:
        strengths.append("Solid pitch foundation across most sustained notes.")
        improvements.append("Minor pitch drift appears between note transitions.")
        suggestions.append("Hold each vowel for 4 seconds against a reference piano note.")
    else:
        improvements.append("Your pitch fluctuates frequently. Try practising slowly with a reference musical note.")
        suggestions.append("Sing slow 5-note scales using a reference pitch before attempting full songs.")

    if avg_db < -34:
        improvements.append("Your recording is too quiet. Try recording in a quieter environment with the microphone closer to your voice.")
        suggestions.append("Practise diaphragmatic breathing to support stronger projection.")
    else:
        strengths.append(f"Clear vocal projection ({avg_db} dBFS) for reliable pitch tracking.")

    if stability_score >= 80:
        strengths.append("Steady vocal airflow with minimal unintended pitch wobble.")
    else:
        improvements.append("Unstable pitch segments detected. Relax your jaw and focus on steady breath.")
        suggestions.append("Practise the Voice Stability Exercise on a comfortable middle-range vowel.")

    return {
        "strengths": strengths,
        "improvements": improvements,
        "practice_suggestions": suggestions,
        "encouragement": "Keep practising consistently — small daily sessions build strong vocal control.",
    }

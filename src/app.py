from pathlib import Path

from flask import Flask, send_from_directory

from routes import api

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


def create_app():
    """Create and configure the Flask application."""
    app = Flask(
        __name__,
        static_folder=str(STATIC_DIR),
        static_url_path="/static",
    )
    app.register_blueprint(api)

    @app.get("/")
    def index():
        return send_from_directory(STATIC_DIR, "index.html")

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)

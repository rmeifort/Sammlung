from flask import Flask, jsonify, request, session, redirect, url_for
from flask_cors import CORS
from functools import wraps
import sqlite3
import os
from datetime import datetime
import hashlib

app = Flask(__name__, static_folder='../frontend', static_url_path='')
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key')
app.config['UPLOAD_FOLDER'] = os.environ.get('UPLOAD_FOLDER', os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data', 'uploads'))
app.config['DATABASE'] = os.environ.get('DATABASE_URL', os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data', 'site.db'))

CORS(app, resources={r"/api/*": {"origins": "*"}})

# Authentication Decorator
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Authentication required'}), 401
        return f(*args, **kwargs)
    return decorated_function

# Database Helper
def get_db():
    conn = sqlite3.connect(app.config['DATABASE'])
    conn.row_factory = sqlite3.Row
    return conn

# Initialize Database
def init_db():
    with app.app_context():
        db = get_db()
        db.executescript('''
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                email TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            CREATE TABLE IF NOT EXISTS photos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                title TEXT,
                description TEXT,
                album TEXT,
                uploaded_by INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (uploaded_by) REFERENCES users(id)
            );
            
            CREATE TABLE IF NOT EXISTS music (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                title TEXT NOT NULL,
                artist TEXT,
                album TEXT,
                duration INTEGER,
                uploaded_by INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (uploaded_by) REFERENCES users(id)
            );
            
            CREATE TABLE IF NOT EXISTS files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                title TEXT,
                description TEXT,
                file_type TEXT,
                size INTEGER,
                uploaded_by INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (uploaded_by) REFERENCES users(id)
            );
            
            CREATE TABLE IF NOT EXISTS admin_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                action TEXT NOT NULL,
                details TEXT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            );
        ''')
        db.commit()

# Routes
@app.route('/')
def index():
    return app.send_static_file('index.html')

@app.route('/lebenslauf')
def lebenslauf():
    return app.send_static_file('lebenslauf.html')

@app.route('/kontakt')
def kontakt():
    return app.send_static_file('kontakt.html')

@app.route('/anmelden')
def anmelden():
    return app.send_static_file('anmelden.html')

@app.route('/fotoalbum')
@login_required
def fotoalbum():
    return app.send_static_file('fotoalbum.html')

@app.route('/musikbox')
@login_required
def musikbox():
    return app.send_static_file('musikbox.html')

@app.route('/filebox')
@login_required
def filebox():
    return app.send_static_file('filebox.html')

@app.route('/admin')
@login_required
def admin():
    return app.send_static_file('admin.html')

# API Routes
@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    db = get_db()
    user = db.execute(
        'SELECT * FROM users WHERE username = ?',
        (username,)
    ).fetchone()
    
    if user and hashlib.sha256(password.encode()).hexdigest() == user['password_hash']:
        session['user_id'] = user['id']
        session['username'] = user['username']
        session['is_admin'] = user.get('is_admin', 0)
        return jsonify({'success': True, 'user': {'id': user['id'], 'username': user['username'], 'is_admin': user.get('is_admin', 0)}})
    
    return jsonify({'success': False, 'error': 'Invalid credentials'}), 401

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True})

@app.route('/api/user')
def get_user():
    if 'user_id' in session:
        return jsonify({
            'logged_in': True,
            'user': {
                'id': session['user_id'],
                'username': session['username'],
                'is_admin': session.get('is_admin', 0)
            }
        })
    return jsonify({'logged_in': False})

# Photo API
@app.route('/api/photos', methods=['GET'])
@login_required
def get_photos():
    db = get_db()
    photos = db.execute('SELECT * FROM photos ORDER BY created_at DESC').fetchall()
    return jsonify([dict(p) for p in photos])

@app.route('/api/photos', methods=['POST'])
@login_required
def upload_photo():
    # Implementation for photo upload
    return jsonify({'success': True, 'message': 'Photo upload endpoint'})

# Music API
@app.route('/api/music', methods=['GET'])
@login_required
def get_music():
    db = get_db()
    music = db.execute('SELECT * FROM music ORDER BY created_at DESC').fetchall()
    return jsonify([dict(m) for m in music])

# Files API
@app.route('/api/files', methods=['GET'])
@login_required
def get_files():
    db = get_db()
    files = db.execute('SELECT * FROM files ORDER BY created_at DESC').fetchall()
    return jsonify([dict(f) for f in files])

# Admin API
@app.route('/api/admin/stats')
@login_required
def admin_stats():
    db = get_db()
    stats = {
        'users': db.execute('SELECT COUNT(*) FROM users').fetchone()[0],
        'photos': db.execute('SELECT COUNT(*) FROM photos').fetchone()[0],
        'music': db.execute('SELECT COUNT(*) FROM music').fetchone()[0],
        'files': db.execute('SELECT COUNT(*) FROM files').fetchone()[0]
    }
    return jsonify(stats)

@app.route('/api/admin/logs')
@login_required
def admin_logs():
    db = get_db()
    logs = db.execute('SELECT * FROM admin_logs ORDER BY timestamp DESC LIMIT 100').fetchall()
    return jsonify([dict(l) for l in logs])

if __name__ == '__main__':
    init_db()
    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    app.run(debug=True, host='0.0.0.0', port=8001)

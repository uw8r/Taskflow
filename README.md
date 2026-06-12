# Taskflow — Todo App

A full-stack todo list web app with login system.
**Stack:** HTML · CSS · JavaScript (vanilla) · PHP 8+ · MySQL/MariaDB

---

## Setup

### 1. Database
```sql
-- In phpMyAdmin or MySQL CLI:
SOURCE /path/to/todo-app/database.sql;
```

### 2. Configure DB credentials
Edit `api/config.php`:
```php
define('DB_HOST', 'localhost');
define('DB_NAME', 'todo_app');
define('DB_USER', 'root');   // your DB user
define('DB_PASS', '');       // your DB password
```

### 3. Web Server
Place the project folder in your web root:
- **XAMPP:** `C:/xampp/htdocs/todo-app/`
- **LAMP (CachyOS/Arch):** `/home/your-user/www/todo-app/` (adjust Apache config)
- **Local:** `php -S localhost:8000` in the project folder

Then visit: `http://localhost/todo-app/` (or `http://localhost:8000/`)

---

## Project Structure
```
todo-app/
├── index.html          # Frontend SPA
├── database.sql        # DB schema
├── api/
│   ├── config.php      # DB connection + helpers
│   ├── auth.php        # Login / Register / Logout / Check
│   └── todos.php       # Full CRUD for tasks
└── assets/
    ├── css/style.css
    └── js/app.js
```

## Features
- Register & login with hashed passwords (bcrypt)
- Session-based auth
- Create / edit / delete tasks
- Priority levels: Low · Medium · High
- Status: Pending · In Progress · Done
- Due dates with overdue highlighting
- Filter by status & priority
- Search tasks
- Progress bar
- Responsive design

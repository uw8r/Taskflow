<?php
// api/auth.php - Login, Register, Logout, Check session
session_start();
require_once 'config.php';

$action = $_GET['action'] ?? '';

switch ($action) {

    // ── REGISTER ─────────────────────────────────────────────
    case 'register':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['error' => 'Method not allowed'], 405);

        $body    = getRequestBody();
        $username = trim($body['username'] ?? '');
        $email    = trim($body['email'] ?? '');
        $password = $body['password'] ?? '';

        if (!$username || !$email || !$password)
            jsonResponse(['error' => 'All fields are required'], 400);

        if (strlen($username) < 3 || strlen($username) > 50)
            jsonResponse(['error' => 'Username must be 3–50 characters'], 400);

        if (!filter_var($email, FILTER_VALIDATE_EMAIL))
            jsonResponse(['error' => 'Invalid email address'], 400);

        if (strlen($password) < 6)
            jsonResponse(['error' => 'Password must be at least 6 characters'], 400);

        $db = getDB();

        // Check uniqueness
        $stmt = $db->prepare('SELECT id FROM users WHERE username = ? OR email = ?');
        $stmt->execute([$username, $email]);
        if ($stmt->fetch())
            jsonResponse(['error' => 'Username or email already taken'], 409);

        $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
        $stmt = $db->prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)');
        $stmt->execute([$username, $email, $hash]);

        $userId = (int)$db->lastInsertId();
        $_SESSION['user_id']   = $userId;
        $_SESSION['username']  = $username;

        jsonResponse(['success' => true, 'user' => ['id' => $userId, 'username' => $username, 'email' => $email]]);

    // ── LOGIN ─────────────────────────────────────────────────
    case 'login':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['error' => 'Method not allowed'], 405);

        $body     = getRequestBody();
        $login    = trim($body['login'] ?? '');    // username or email
        $password = $body['password'] ?? '';

        if (!$login || !$password)
            jsonResponse(['error' => 'Username/email and password are required'], 400);

        $db   = getDB();
        $stmt = $db->prepare('SELECT * FROM users WHERE username = ? OR email = ?');
        $stmt->execute([$login, $login]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash']))
            jsonResponse(['error' => 'Invalid credentials'], 401);

        $_SESSION['user_id']  = (int)$user['id'];
        $_SESSION['username'] = $user['username'];

        jsonResponse(['success' => true, 'user' => [
            'id'       => (int)$user['id'],
            'username' => $user['username'],
            'email'    => $user['email'],
        ]]);

    // ── LOGOUT ────────────────────────────────────────────────
    case 'logout':
        session_destroy();
        jsonResponse(['success' => true]);

    // ── CHECK SESSION ─────────────────────────────────────────
    case 'check':
        if (!empty($_SESSION['user_id'])) {
            $db   = getDB();
            $stmt = $db->prepare('SELECT id, username, email FROM users WHERE id = ?');
            $stmt->execute([$_SESSION['user_id']]);
            $user = $stmt->fetch();
            jsonResponse(['authenticated' => true, 'user' => $user]);
        }
        jsonResponse(['authenticated' => false]);

    default:
        jsonResponse(['error' => 'Unknown action'], 400);
}

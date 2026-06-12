<?php
// api/todos.php - Full CRUD for todos (auth required)
session_start();
require_once 'config.php';

// ── Auth guard ────────────────────────────────────────────────
if (empty($_SESSION['user_id'])) {
    jsonResponse(['error' => 'Unauthenticated'], 401);
}
$userId = (int)$_SESSION['user_id'];

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;
$db     = getDB();

switch ($method) {

    // ── GET: list or single ───────────────────────────────────
    case 'GET':
        if ($id) {
            $stmt = $db->prepare('SELECT * FROM todos WHERE id = ? AND user_id = ?');
            $stmt->execute([$id, $userId]);
            $todo = $stmt->fetch();
            if (!$todo) jsonResponse(['error' => 'Not found'], 404);
            jsonResponse($todo);
        }

        // Filters
        $status   = $_GET['status'] ?? null;
        $priority = $_GET['priority'] ?? null;
        $search   = $_GET['search'] ?? null;

        $sql    = 'SELECT * FROM todos WHERE user_id = ?';
        $params = [$userId];

        if ($status)   { $sql .= ' AND status = ?';   $params[] = $status; }
        if ($priority) { $sql .= ' AND priority = ?'; $params[] = $priority; }
        if ($search)   { $sql .= ' AND title LIKE ?';  $params[] = '%' . $search . '%'; }

        $sql .= ' ORDER BY
            CASE status WHEN "pending" THEN 0 WHEN "in_progress" THEN 1 ELSE 2 END,
            CASE priority WHEN "high" THEN 0 WHEN "medium" THEN 1 ELSE 2 END,
            created_at DESC';

        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        jsonResponse($stmt->fetchAll());

    // ── POST: create ──────────────────────────────────────────
    case 'POST':
        $body = getRequestBody();
        $title = trim($body['title'] ?? '');

        if (!$title) jsonResponse(['error' => 'Title is required'], 400);
        if (strlen($title) > 255) jsonResponse(['error' => 'Title too long'], 400);

        $desc     = trim($body['description'] ?? '') ?: null;
        $priority = in_array($body['priority'] ?? '', ['low','medium','high']) ? $body['priority'] : 'medium';
        $dueDate  = !empty($body['due_date']) ? $body['due_date'] : null;

        $stmt = $db->prepare(
            'INSERT INTO todos (user_id, title, description, priority, due_date) VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute([$userId, $title, $desc, $priority, $dueDate]);

        $newId = (int)$db->lastInsertId();
        $stmt  = $db->prepare('SELECT * FROM todos WHERE id = ?');
        $stmt->execute([$newId]);
        jsonResponse($stmt->fetch(), 201);

    // ── PUT: update ───────────────────────────────────────────
    case 'PUT':
        if (!$id) jsonResponse(['error' => 'ID required'], 400);

        // Ownership check
        $stmt = $db->prepare('SELECT id FROM todos WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $userId]);
        if (!$stmt->fetch()) jsonResponse(['error' => 'Not found'], 404);

        $body   = getRequestBody();
        $fields = [];
        $params = [];

        if (isset($body['title'])) {
            $title = trim($body['title']);
            if (!$title) jsonResponse(['error' => 'Title cannot be empty'], 400);
            $fields[] = 'title = ?'; $params[] = $title;
        }
        if (array_key_exists('description', $body)) {
            $fields[] = 'description = ?'; $params[] = trim($body['description']) ?: null;
        }
        if (isset($body['priority']) && in_array($body['priority'], ['low','medium','high'])) {
            $fields[] = 'priority = ?'; $params[] = $body['priority'];
        }
        if (isset($body['status']) && in_array($body['status'], ['pending','in_progress','done'])) {
            $fields[] = 'status = ?'; $params[] = $body['status'];
        }
        if (array_key_exists('due_date', $body)) {
            $fields[] = 'due_date = ?'; $params[] = $body['due_date'] ?: null;
        }

        if (empty($fields)) jsonResponse(['error' => 'Nothing to update'], 400);

        $params[] = $id;
        $db->prepare('UPDATE todos SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);

        $stmt = $db->prepare('SELECT * FROM todos WHERE id = ?');
        $stmt->execute([$id]);
        jsonResponse($stmt->fetch());

    // ── DELETE ────────────────────────────────────────────────
    case 'DELETE':
        if (!$id) jsonResponse(['error' => 'ID required'], 400);

        $stmt = $db->prepare('DELETE FROM todos WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $userId]);

        if ($stmt->rowCount() === 0) jsonResponse(['error' => 'Not found'], 404);
        jsonResponse(['success' => true, 'deleted_id' => $id]);

    default:
        jsonResponse(['error' => 'Method not allowed'], 405);
}

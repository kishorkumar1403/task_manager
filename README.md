# Task Manager

A full-stack task management web app.

## Features
- Register and log in (bcrypt password hashing, JWT)
- Each user can access only their own tasks
- Create, read, update, delete and search tasks
- Real-time sync across tabs and devices (Socket.IO)
- Responsive layout for mobile and desktop

## Tech stack
Node.js, Express, SQLite (`node:sqlite`), Socket.IO, HTML/CSS/JavaScript

## Run locally
Requires Node.js 22.13 or newer.

    npm install
    cp .env.example .env   # set JWT_SECRET
    npm start

Open http://localhost:3000

## API
| Method | Endpoint | Body |
|---|---|---|
| POST | /api/register, /api/login | email, password |
| GET | /api/tasks | - |
| POST | /api/tasks | title, description, status, due |
| PUT | /api/tasks/:id | title, description, status, due |
| DELETE | /api/tasks/:id | - |

Task routes need `Authorization: Bearer <token>`. Status is `todo`, `doing` or `done`.

## Structure
    server.js   API, auth, WebSocket
    db.js       database schema
    public/     frontend

## Before production
Serve over HTTPS and add rate limiting to login and register.

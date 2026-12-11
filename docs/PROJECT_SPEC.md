# ApplyTrack — Project Specification

**Project:** ApplyTrack — Internship and Job Application Management System  
**Assessment:** Frigga Cloud Software Developer Internship  
**Stack:** MERN (MongoDB, Express.js, React, Node.js)

---

## 1. Problem Statement

Students and job seekers struggle to manage multiple internship and job applications across spreadsheets, emails, and disparate portals, leading to missed deadlines, lost interview notes, and unclear application status tracking.

## 2. Proposed Solution

ApplyTrack provides a centralized platform to manage application records, track hiring statuses, schedule and record interviews, store preparation notes, and monitor upcoming deadlines in one organized workspace.

---

## 3. Domain Definitions

### Core Application Statuses
- `Applied`
- `Shortlisted`
- `Interview`
- `Selected`
- `Rejected`

### Job Types
- `Internship`
- `Full-time`
- `Part-time`
- `Contract`

---

## 4. Feature Priorities

### P0 — Core MVP (Must Have)
- User registration and login
- Dashboard overview
- Application CRUD (Create, Read, Update, Delete)
- Search and filtering
- Status tracking
- Protected user data (strict per-user ownership and authentication)

### P1 — Enhanced Workflow (Should Have)
- Interview management
- Application and interview notes
- Upcoming deadlines tracking
- Application analytics
- Pagination

### P2 — Nice to Have (Future Enhancements)
- CSV export
- Profile management
- Advanced analytics
- Activity history
- Theme preferences

---

## 5. Multi-Phase Development Workflow

1. **Phase 1 (Project Foundation — Current):** Directory scaffolding, React + Vite + Tailwind CSS v4 client verification screen, Express ES module server with `/api/health`, environment templates, `.gitignore`, and foundational documentation.
2. **Code Analysis Stage:** Static analysis, code quality review, and refinements using VS Code with Code0.
3. **Phase 2+ (Integration & Core Features):** MongoDB connection, Mongoose schemas (`Users`, `Applications`, `Interviews`), authentication, protected CRUD APIs, and full React UI.

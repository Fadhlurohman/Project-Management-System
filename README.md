# Taskora — Project Management System

Taskora adalah aplikasi web *Project Management System* full-stack untuk mengelola workspace, tim, proyek, tugas, Kanban board, komentar, dan activity log secara terpusat.

---

## Fitur Utama

- **Autentikasi & Manajemen Profil**: Registrasi dan login menggunakan email dan password dengan hashing `scrypt`, session cookie JWT `HttpOnly` yang ditandatangani, edit profil, dan ubah password.
- **Workspace & Role-Based Access Control (RBAC)**: Dukungan multi-workspace dengan pemeriksaan hak akses di sisi server untuk role `ADMIN`, `PROJECT_MANAGER`, dan `MEMBER`.
- **Manajemen Proyek**: Membuat, memfilter, mengurutkan, mengubah, dan menghapus proyek (`PLANNING`, `IN_PROGRESS`, `COMPLETED`, `ON_HOLD`) lengkap dengan tanggal mulai, deadline, serta pengelolaan anggota proyek.
- **Manajemen Tugas & Kanban Board**: Membuat dan menugaskan task (`TODO`, `IN_PROGRESS`, `REVIEW`, `DONE`) dengan prioritas (`LOW`, `MEDIUM`, `HIGH`), deadline, Kanban board drag-and-drop dengan rollback otomatis jika API gagal, serta halaman **My Tasks**.
- **Komentar & Activity Log**: Diskusi komentar pada setiap tugas dan pencatatan aktivitas otomatis per workspace (`WORKSPACE_*`, `PROJECT_*`, `TASK_*`, `COMMENT_*`).
- **Dashboard Workspace**: Ringkasan jumlah proyek, distribusi status tugas, tugas yang mendekati atau melewati deadline, dan aktivitas terbaru.
- **Pengujian Otomatis**: Unit test dan integration test API menggunakan Jest dan Supertest pada database PostgreSQL testing yang terpisah.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **Backend**: Next.js Route Handlers (REST API), validasi Zod
- **Database**: PostgreSQL (>= 15), Prisma ORM 8 (`@prisma/orm-postgres`)
- **Auth & Keamanan**: Session JWT HS256 via Web Crypto (`HttpOnly` cookies), hashing password `crypto.scrypt`, RBAC di sisi server
- **Testing & Kualitas Kode**: Jest, ts-jest, Supertest, ESLint, Prettier

---

## Arsitektur Singkat

```text
src/
├── app/
│   ├── (auth)/              # Halaman publik login & register
│   ├── (dashboard)/         # Halaman terlindungi: dashboard, workspace, proyek, Kanban, tugas, settings
│   └── api/                 # REST API Route Handlers (/api/auth, /api/workspaces, /api/projects, /api/tasks, /api/comments)
├── features/                # Komponen UI client berdasarkan domain fitur
├── lib/
│   ├── auth/                # Hashing password, JWT session, DAL, dan helper RBAC
│   ├── dashboard/           # Query agregasi untuk ringkasan dashboard workspace
│   ├── validations/         # Skema validasi request & query menggunakan Zod
│   ├── api-response.ts      # Helper format response JSON sukses & error yang konsisten
│   └── prisma.ts            # Re-export database client
├── prisma/                  # Prisma contract (contract.prisma, contract.json, contract.d.ts, db.ts)
└── proxy.ts                 # Proteksi route dan redirect autentikasi
```

---

## Skema Database (ERD)

```mermaid
erDiagram
  users ||--o{ workspace_members : "tergabung"
  workspaces ||--o{ workspace_members : "memiliki"
  workspaces ||--o{ projects : "berisi"
  workspaces ||--o{ activity_logs : "mencatat"
  users ||--o{ activity_logs : "melakukan"
  users ||--o{ projects : "membuat"
  projects ||--o{ project_members : "memiliki"
  users ||--o{ project_members : "bergabung"
  projects ||--o{ tasks : "berisi"
  users ||--o{ tasks : "ditugaskan / membuat"
  tasks ||--o{ comments : "memiliki"
  users ||--o{ comments : "menulis"
```

Tabel utama yang didefinisikan pada `src/prisma/contract.prisma`:
`users`, `workspaces`, `workspace_members`, `projects`, `project_members`, `tasks`, `comments`, `activity_logs`.

---

## Instalasi & Konfigurasi

### 1. Prasyarat
- Node.js 20+ (diuji pada Node 24)
- PostgreSQL 15+

### 2. Instalasi Dependensi

```bash
npm install
```

### 3. Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env`, lalu isi nilainya:

```bash
cp .env.example .env
```

Variabel yang wajib diisi di `.env`:

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Connection string PostgreSQL untuk development/production |
| `TEST_DATABASE_URL` | Connection string PostgreSQL terpisah khusus automated test |
| `AUTH_SECRET` | Secret acak untuk signing JWT (minimal 16 karakter, disarankan 32+) |
| `AUTH_URL` | URL dasar aplikasi (misalnya `http://localhost:3000`) |

> **Catatan keamanan**: Jangan pernah melakukan commit file `.env` atau kredensial asli ke Git.

### 4. Setup Database, Migration, dan Seed

Buat database (misalnya `taskora` dan `taskora_test`) di PostgreSQL, lalu jalankan migration:

```bash
# Terapkan migration ke database development (DATABASE_URL)
npx prisma db migrate

# Cek status migration
npx prisma migration status
```

Untuk menerapkan migration ke database testing (`TEST_DATABASE_URL`) sebelum menjalankan test, arahkan `DATABASE_URL` ke `TEST_DATABASE_URL` lalu jalankan `npx prisma db migrate`.

> **Catatan Seed**: Data awal dapat dibuat langsung melalui halaman `/register` dan UI aplikasi. Belum ada script seed terpisah di `package.json`.

---

## Menjalankan Aplikasi

```bash
# Mode development
npm run dev

# Build & jalankan mode production lokal
npm run build
npm run start
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

---

## Menjalankan Test & Pengecekan Kualitas

Pengujian berjalan menggunakan `TEST_DATABASE_URL` (dengan pengaman yang menolak berjalan jika `TEST_DATABASE_URL` kosong atau sama dengan `DATABASE_URL`):

```bash
# Jalankan seluruh unit test dan integration test secara berurutan
npm test

# Jalankan unit test saja
npm run test:unit

# Jalankan API integration test saja
npm run test:integration

# Cek tipe TypeScript & lint
npx tsc --noEmit
npm run lint
```

---

## Daftar Endpoint REST API

Seluruh endpoint menggunakan format JSON yang konsisten:
- Sukses: `{ "data": { ... } }`
- Error: `{ "error": { "code": "...", "message": "...", "details": { ... } } }`

### Authentication
- `POST /api/auth/register` — Registrasi akun baru dan set session cookie
- `POST /api/auth/login` — Login dengan email dan password
- `POST /api/auth/logout` — Hapus session cookie
- `GET /api/auth/me` — Ambil data pengguna yang sedang login
- `PATCH /api/auth/me` — Ubah profil pengguna
- `PATCH /api/auth/password` — Ubah password pengguna

### Workspaces & Members
- `GET /api/workspaces` — Daftar workspace yang diikuti (pagination & search)
- `POST /api/workspaces` — Buat workspace baru (pembuat otomatis menjadi `ADMIN`)
- `GET /api/workspaces/:workspaceId` — Detail workspace
- `PATCH /api/workspaces/:workspaceId` — Ubah pengaturan workspace (khusus `ADMIN`)
- `DELETE /api/workspaces/:workspaceId` — Hapus workspace (khusus `ADMIN`)
- `GET /api/workspaces/:workspaceId/members` — Daftar anggota workspace
- `POST /api/workspaces/:workspaceId/members` — Tambah anggota berdasarkan email (khusus `ADMIN`)
- `PATCH /api/workspaces/:workspaceId/members/:memberId` — Ubah role anggota (khusus `ADMIN`)
- `DELETE /api/workspaces/:workspaceId/members/:memberId` — Hapus anggota dari workspace (khusus `ADMIN`)

### Projects & Project Members
- `GET /api/workspaces/:workspaceId/projects` — Daftar proyek dalam workspace (pagination, filter, sort)
- `POST /api/workspaces/:workspaceId/projects` — Buat proyek baru (`ADMIN` / `PROJECT_MANAGER`)
- `GET /api/projects/:projectId` — Detail proyek
- `PATCH /api/projects/:projectId` — Ubah informasi proyek (`ADMIN` / `PROJECT_MANAGER`)
- `DELETE /api/projects/:projectId` — Hapus proyek (`ADMIN` / `PROJECT_MANAGER`)
- `GET /api/projects/:projectId/members` — Daftar anggota proyek
- `POST /api/projects/:projectId/members` — Tambah anggota workspace ke proyek (`ADMIN` / `PROJECT_MANAGER`)
- `DELETE /api/projects/:projectId/members/:memberId` — Hapus anggota dari proyek (`ADMIN` / `PROJECT_MANAGER`)

### Tasks & Comments
- `GET /api/projects/:projectId/tasks` — Daftar tugas dalam proyek (pagination, filter, sort)
- `POST /api/projects/:projectId/tasks` — Buat tugas baru (`ADMIN` / `PROJECT_MANAGER`; assignee harus anggota proyek)
- `GET /api/tasks` — Daftar tugas yang ditugaskan ke pengguna saat ini lintas workspace
- `GET /api/tasks/:taskId` — Detail tugas
- `PATCH /api/tasks/:taskId` — Ubah tugas (`ADMIN` / `PROJECT_MANAGER` edit penuh; `MEMBER` assignee hanya status)
- `DELETE /api/tasks/:taskId` — Hapus tugas (`ADMIN` / `PROJECT_MANAGER`)
- `GET /api/tasks/:taskId/comments` — Daftar komentar pada tugas
- `POST /api/tasks/:taskId/comments` — Tambah komentar pada tugas
- `DELETE /api/comments/:commentId` — Hapus komentar (pembuat komentar atau `ADMIN` / `PROJECT_MANAGER`)

### Dashboard & Activity Log
- `GET /api/workspaces/:workspaceId/dashboard` — Ringkasan statistik proyek, status tugas, deadline, dan aktivitas terbaru
- `GET /api/workspaces/:workspaceId/activities` — Riwayat aktivitas workspace (pagination)

---

## Panduan Deployment

1. Siapkan database PostgreSQL 15+ untuk production (misalnya Neon, Supabase, Railway, atau RDS).
2. Atur environment variables pada platform hosting (misalnya Vercel):
   - `DATABASE_URL`
   - `AUTH_SECRET` (string acak yang kuat, 32+ karakter)
   - `AUTH_URL` (URL `https://...` aplikasi yang sudah dideploy)
3. Jalankan migration database production:
   ```bash
   npx prisma db migrate
   ```
4. Build dan jalankan aplikasi:
   ```bash
   npm run build
   npm run start
   ```
   > **Catatan**: Jika melakukan build di lingkungan yang membatasi worker CSS Turbopack, gunakan `npx next build --webpack`.

---
# Online Exam Office Web App

A modern, mobile-friendly **Online Exam Office** web application built with **React, TypeScript, Tailwind CSS v4, SheetJS (`xlsx`), and Supabase**.

## Features

### 1. Teacher Mobile Panel
- Login with **Teacher ID** & **Password** (verified server-side via Supabase `pgcrypto` RPC `verify_teacher_login`).
- Scoped strictly to the logged-in teacher's **assigned class & subject**.
- Large, thumb-friendly mobile buttons (`52px+` touch targets) and numeric keypad marks inputs (`inputMode="decimal"`).
- One-tap **Absent** checkbox that automatically clears & disables the score input.
- Optional expandable remark note per student.
- Live completion progress bar, inline validation (`0` to `max_marks`), and sticky bottom **Save Draft** / **Final Submit & Lock** action bar with confirmation modal.
- Once locked, inputs stay read-only until unlocked by Admin.

### 2. Admin Main Control Panel
- Secure Admin login (`verify_admin_login` RPC).
- **Live Submissions Dashboard**: real-time tracker of all teachers (`Submitted & Locked` vs `Draft` vs `Unlocked` vs `Pending`) with completion bars, timestamps, **Unlock** (with optional note to teacher), **Lock Now**, **Edit Marks** override modal, and **+ Add Teacher**.
- **Master Marks List**: consolidated multi-subject marksheet with class filter, search, totals, percentages, grades (`A+`–`F`), Pass/Fail/Absent/Incomplete badges, and click-to-edit subject cells.
- **CSV / Excel Student Upload**: upload `.csv`, `.xlsx`, or `.xls` student lists (with flexible column header matching), preview rows before confirming, upsert by Roll Number, and download a sample `.xlsx` template.
- **Exports & PDF Report**:
  - **Excel (.xlsx)** workbook with `Master Results` and `Submission Status` sheets.
  - **CSV** export for any selected class or all classes.
  - **Printable PDF Report** formatted as an official A4 landscape Examination Gazette with summary counts and signature blocks (`window.print()`).

## Supabase Setup (One-Time)

Your Supabase credentials are pre-configured in `.env`:
- URL: `https://sojsnnygdbtyaxvvjcik.supabase.co`
- Key: `sb_publishable_pMh2qjxUUPohZVQgdhN3qg_HxM614cw`

1. Open your Supabase Dashboard → **SQL Editor** → **New Query**.
2. Paste the contents of [`supabase/schema.sql`](./supabase/schema.sql) and click **Run**.
3. Reload the app (or click **Demo · SQL → Test & Reconnect** inside the app) — it will switch automatically from Local Demo Mode to **Supabase Live** with real-time syncing!

### Default Seeded Accounts
| Role | ID / Username | Password | Assignment |
|---|---|---|---|
| Admin | `admin` | `admin123` | Controller of Examinations |
| Teacher | `T-101` | `pass123` | Grade 10-A — Mathematics (Draft seeded) |
| Teacher | `T-102` | `pass123` | Grade 10-A — Physics (Locked seeded) |
| Teacher | `T-103` | `pass123` | Grade 10-A — English (Pending) |
| Teacher | `T-104` | `pass123` | Grade 9-B — Chemistry (Pending) |

> **Security Note:** For stricter production deployments with hundreds of users, consider migrating login to Supabase Auth (`auth.users`) and tightening RLS policies to `auth.uid()` / JWT role claims. The provided schema already hides `password_hash` columns from direct REST queries by locking down `teachers` and `admins` and exposing only `teachers_public` + `SECURITY DEFINER` RPCs.

## Local Development

```bash
npm install
npm run dev
```

To build for production:

```bash
npm run build
```

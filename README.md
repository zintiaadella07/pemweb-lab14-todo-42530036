# TaskFlow - Praktikum 14 Pemrograman Web

Aplikasi full-stack pengelola tugas kuliah dengan RESTful JSON API dan Fetch API.

**Nama:** Zintia Adella
**NIM:** 42530036

## Teknologi
Node.js, Express, MySQL, HTML, CSS, JavaScript (ES6+)

## Fitur
- Tambah, lihat, ubah, dan hapus tugas tanpa memuat ulang halaman
- Ringkasan statistik tugas
- Pencarian real-time dan filter status
- Modal konfirmasi hapus dan notifikasi toast
- Penanda tugas terlambat (Lab Challenge)

## Cara Instalasi
1. Install dependensi: `npm install`
2. Jalankan `database.sql` di MySQL
3. Salin `.env.example` menjadi `.env`, lalu sesuaikan password MySQL
4. Jalankan server: `npm run dev`
5. Buka `http://localhost:3000`

## Kontrak API
| Method | Endpoint | Fungsi | Status |
|---|---|---|---|
| GET | `/api/tasks?q=&status=` | Daftar tugas dan ringkasan | 200, 500 |
| GET | `/api/tasks/:id` | Detail tugas | 200, 400, 404, 500 |
| POST | `/api/tasks` | Tambah tugas | 201, 400, 500 |
| PUT | `/api/tasks/:id` | Ubah tugas atau status | 200, 400, 404, 500 |
| DELETE | `/api/tasks/:id` | Hapus tugas | 200, 400, 404, 500 |

### Contoh Body POST
```json
{
  "title": "Kerjakan laporan",
  "category": "Praktikum",
  "priority": "Sedang",
  "due_date": "2026-12-30"
}
```

### Format Respons
```json
{ "sukses": true, "pesan": "Tugas baru berhasil ditambahkan.", "data": {} }
```
# Pacu Perahu

Kuis balap perahu 3D untuk papan interaktif. Satu layar, 1–4 pemain, dan setiap pemain menjawab di panelnya sendiri. Jawaban benar membuat jalur melaju. Jawaban salah membuat perahu oleng sebentar. Jika hanya ada 1 pemain, ia berlomba melawan perahu bayangan.

Semua model 3D (perahu jalur, pendayung, penonton, tribun, pohon, gerbang) dibuat dengan kode. Proyek ini tidak memakai gambar dari internet. Huruf disimpan di proyek sendiri, tanpa Google Fonts. Setelah dibuka sekali, game tetap jalan tanpa internet (PWA).

## Menjalankan di komputer

Butuh Node.js 22.

```powershell
npm install
```

```powershell
npm run dev
```

Buka alamat yang muncul, misalnya `http://localhost:5173`.

| Perintah | Hasil |
| --- | --- |
| `npm run build` | Situs untuk Cloudflare Pages di folder `dist` |
| `npm run build:blogger` | Potongan HTML untuk Blogger di `dist-blogger/pacu-perahu-blogger.html` |
| `npm run preview` | Mencoba hasil `dist` di komputer |

## Pasang di Cloudflare Pages

### 1. Simpan proyek di GitHub

1. Buat repositori baru di GitHub, misalnya `pacu-perahu`. Pilih Private atau Public.
2. Unggah isi folder `pacu-perahu`. Folder `node_modules`, `dist`, `dist-single`, dan `dist-blogger` tidak ikut karena sudah tercantum di `.gitignore`.

### 2. Buat proyek Pages

1. Masuk ke dash.cloudflare.com, lalu buka **Workers & Pages**.
2. Klik **Create**, pilih tab **Pages**, lalu klik **Connect to Git**.
3. Pilih repositori `pacu-perahu`, lalu klik **Begin setup**.
4. Isi pengaturan build:
   - **Project name**: `pacu-perahu`
   - **Production branch**: `main`
   - **Framework preset**: `None`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
5. Buka **Environment variables (advanced)**, lalu tambahkan `NODE_VERSION` dengan nilai `22`. File `.node-version` juga sudah berisi 22, jadi langkah ini hanya pengaman.
6. Klik **Save and Deploy**. Tunggu sampai muncul alamat `https://pacu-perahu.pages.dev`, lalu coba buka.

### 3. Pasang subdomain kelasbaru.my.id

1. Di proyek Pages `pacu-perahu`, buka tab **Custom domains**.
2. Klik **Set up a custom domain**.
3. Ketik `perahu.kelasbaru.my.id`, lalu klik **Continue**.
4. Domain `kelasbaru.my.id` sudah dikelola di Cloudflare, jadi Cloudflare menawarkan pembuatan record CNAME otomatis. Klik **Activate domain**.
5. Tunggu status berubah menjadi **Active**. Biasanya beberapa menit. Sertifikat SSL dibuat otomatis.
6. Buka `https://perahu.kelasbaru.my.id`.

Catatan:

- Pakai subdomain satu tingkat saja, misalnya `perahu.kelasbaru.my.id`. SSL gratis Cloudflare tidak mencakup dua tingkat seperti `game.perahu.kelasbaru.my.id`.
- Jika penambahan record gagal karena kuota DNS penuh, hapus dulu record sisa Vercel yang sudah tidak dipakai di **DNS → Records** (yang mengarah ke IP `64.29.17.x` atau `216.198.79.x`). Setelah itu ulangi langkah 2.
- Rocket Loader biarkan mati karena bisa mengganggu skrip game.
- Setiap kali Anda mengunggah perubahan ke branch `main`, Cloudflare membangun ulang situs secara otomatis.

## Pasang di Blogger

Ada dua cara.

**Cara A (disarankan): sematkan situs Cloudflare.** Postingan tetap ringan, dan pembaruan game langsung terbawa. Tempel kode ini di mode **Tampilan HTML**:

```html
<div style="position:relative;width:100%;aspect-ratio:16/9;min-height:420px">
  <iframe src="https://perahu.kelasbaru.my.id/" title="Pacu Perahu" allow="fullscreen; autoplay" allowfullscreen
    style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:14px"></iframe>
</div>
```

**Cara B: game utuh di dalam postingan.** Jalankan `npm run build:blogger`. Buka `dist-blogger/pacu-perahu-blogger.html`, salin seluruh isinya (±260 KB), lalu tempel di mode **Tampilan HTML**. Cara ini tidak bergantung pada situs lain. Kekurangannya, setiap pembaruan game harus ditempel ulang.

## Cara bermain di kelas

1. Ketuk layar pembuka. Trailer singkat diputar, dan tombol **Lewati** langsung membuka menu.
2. Pilih jumlah pemain dan ketik nama setiap pemain.
3. Pilih paket soal: paket bawaan (Campuran, Budaya Pacu Jalur, Matematika SD Kelas 4–6, Latihan TKA Matematika SD Kelas 6) atau paket buatan sendiri.
4. Tekan tombol layar penuh di pojok kanan atas, lalu **Mulai balapan**.
5. Setelah juara pertama finis, pemain lain diberi waktu 20 detik.
6. Juara diumumkan dengan kembang api, konfeti, dan fanfare. Tombol **Lewati** langsung membuka layar hasil.
7. Di layar hasil, pilih **Unduh PDF** atau **Unduh Excel** untuk rekap nilai, atau **Salin rekap** untuk ditempel ke Google Sheets.

### Identitas rekap

Tombol **Identitas rekap** di bawah **Mulai balapan** berisi Guru, Sekolah, Kelas, dan Mata pelajaran. Isi sekali sebelum bermain. Data ini dicetak di kepala rekap PDF dan Excel, dan tersimpan di peramban perangkat tersebut. Jika belum lengkap saat mengunduh, formulirnya muncul lebih dulu.

Rekap berisi peringkat, nama, waktu, jumlah benar dan salah, akurasi, combo terbaik, dan poin. PDF juga memuat tempat tanda tangan guru.

Tombol **?** di pojok kanan atas membuka petunjuk singkat cara bermain untuk ditunjukkan ke siswa. Tombol ▶ memutar ulang trailer.

### Pengaturan (tombol ⚙)

- **Panjang lintasan** dan **Grafis**.
- **Ukuran panel siswa**: Kecil (pemandangan lebih luas), Sedang, atau Besar (tombol jawaban lebih lebar, cocok untuk papan sentuh).
- **Kamera balapan**: Sinematik berganti sudut ala siaran langsung (dari haluan, menyusuri sisi, dari belakang, berputar, dari tepian). Drone mengikuti rombongan dari atas sehingga semua jalur terlihat.
- **Gaya gambar**: Cat air atau Polos.
- **Suara** dan **Suara penonton**: Meriah (tepuk tangan, siulan, sorak, gendang), Gendang (irama gendang menonjol), atau Tenang.
- **Lagu latar dari perangkat**: pilih berkas lagu (MP3, M4A, OGG, atau WAV, maksimal 25 MB) untuk menu dan untuk balapan. Lagu tersimpan di peramban perangkat itu saja, jadi perlu dipilih lagi di komputer lain. Volume lagu diatur di bawahnya.

Saat balapan, tombol kamera di kanan atas mengganti Sinematik dan Drone. Tombol titik tiga membuka jeda; di sana guru juga bisa mengganti kamera dan ukuran panel tanpa keluar dari balapan.

Nama dan peringkat setiap pemain tampil di atas perahunya selama balapan.

### Membuat dan mengubah soal

Tekan **Kelola soal** di menu.

- **Paket saya** (kiri) berisi paket buatan sendiri. Tekan **+ Paket baru** untuk membuat paket. Paket bawaan tidak bisa diubah langsung: tekan **Salin ke Paket saya**, lalu ubah salinannya.
- Setiap soal berupa kartu. Pilih jenisnya: **Pilihan ganda**, **Benar / Salah**, atau **Isian**.
  - Pilihan ganda: isi empat pilihan, lalu klik huruf A–D untuk menandai kunci jawaban.
  - Benar / Salah: klik **Benar** atau **Salah** sebagai kunci.
  - Isian: tulis jawabannya. Jawaban angka diketik siswa di papan angka. Jawaban kata otomatis diubah menjadi pilihan ganda.
- Tombol di pojok kartu: naik, turun, gandakan, hapus. Soal atau paket yang terhapus bisa dibatalkan lewat tombol **Batalkan** di bagian bawah layar.
- Perubahan tersimpan otomatis di peramban perangkat tersebut, tidak di server. Satu paket perlu minimal 4 soal agar bisa dipakai balapan.

### Impor soal dari JSON, teks, atau AI

Buka tab **Impor** di Kelola soal.

1. **Siapkan soal.** Pilih salah satu:
   - Isi topik, jenjang, jumlah, dan tingkat kesulitan, tekan **Salin prompt**, lalu tempel di ChatGPT, Gemini, atau Claude.
   - Tekan **Pilih file .json atau .txt** untuk membuka file.
   - Tekan **Unduh contoh JSON** atau **Unduh contoh teks** sebagai bahan awal.
2. **Tempel.** Salin seluruh jawaban AI ke kotak tempel. Kalimat pembuka dan penutup dari AI diabaikan.
3. **Periksa.** Ringkasan menunjukkan jumlah soal yang terbaca dan baris yang bermasalah. Tekan **Tambahkan ke paket ini** atau **Jadikan paket baru**.

Format JSON berupa daftar soal di antara `[` dan `]`:

```json
[
  { "tipe": "pg", "soal": "7 × 8 = ...", "opsi": ["54", "56", "58", "64"], "kunci": "B" },
  { "tipe": "bs", "soal": "Pacu Jalur berasal dari Kuantan Singingi", "kunci": "benar" },
  { "tipe": "is", "soal": "125 + 75 = ...", "kunci": "200" }
]
```

| Kolom | Isi |
| --- | --- |
| `tipe` | `pg` pilihan ganda, `bs` benar/salah, `is` isian |
| `soal` | Teks pertanyaan |
| `opsi` | Khusus `pg`: tepat 4 pilihan |
| `kunci` | `pg`: huruf A–D. `bs`: `benar` atau `salah`. `is`: jawabannya |

Format teks juga diterima, satu soal per baris:

```text
PG | 7 × 8 = ... | 54 | 56 | 58 | 64 | B
BS | Pacu Jalur berasal dari Kuantan Singingi | B
IS | 125 + 75 = ... | 200
```

## Grafis

Pilihan **Otomatis** memilih mode Sedang. Pada perangkat lemah, misalnya papan interaktif lama, game turun sendiri ke mode Ringan jika gambar tersendat. Guru juga bisa memilih Tinggi, Sedang, atau Ringan secara manual lewat tombol ⚙. Gaya Cat air otomatis dimatikan di mode Ringan, dan bisa diatur di tempat yang sama.

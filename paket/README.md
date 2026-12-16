# Paket soal bawaan

Setiap file `.json` di folder ini menjadi satu paket soal di menu game. Kode game tidak perlu diubah.

| Folder | Siapa yang bisa memakai |
|---|---|
| `paket/gratis/` | Semua pengguna, versi gratis dan Pro |
| `paket/pro/` | Hanya pengguna Pro. Di versi gratis paketnya tampil dengan tanda "Pro" dan tidak bisa dipilih |

Nama file menjadi nama paket. Contoh: `IPA Kelas 5 - Tumbuhan.json` tampil sebagai **IPA Kelas 5 - Tumbuhan**.

## Langkah menambah paket

1. Buka game dengan lisensi Pro, lalu tekan **Kelola soal**.
2. Buat paket baru dan isi soalnya. Soal juga bisa diambil dari AI lewat tab **Impor**.
3. Tekan **Ekspor JSON**. File tersimpan di folder Unduhan.
4. Ganti nama file sesuai nama paket yang ingin tampil di menu.
5. Pindahkan file ke `paket\gratis` atau `paket\pro`.
6. Unggah ke GitHub dengan salah satu cara di bawah. Paket muncul di web 2 sampai 5 menit kemudian.

## Mengunggah ke GitHub dan web

### Cara A: ketuk dua kali `unggah-paket.bat`

File ini ada di folder utama `pacu-perahu`. Isinya:

1. Memeriksa semua paket. Jika ada file bertanda **SALAH**, belum ada yang diunggah. Perbaiki dulu file itu.
2. Menyimpan perubahan folder `paket` sebagai commit "paket: perbarui paket soal".
3. Mengirimnya ke GitHub (push).

Setelah push, Cloudflare Pages membangun ulang situs secara otomatis. Hanya folder `paket` yang ikut terunggah. Perubahan lain di kode tidak ikut.

Syarat: Git terpasang dan komputer sudah login ke GitHub. Laptop yang dipakai sekarang sudah memenuhi syarat ini.

### Cara B: lewat situs GitHub, tanpa Git

1. Buka `github.com/roy-bryant/pacu-jalur`, lalu masuk ke folder `paket/gratis` atau `paket/pro`.
2. Tekan **Add file → Upload files**, lalu tarik file JSON ke halaman.
3. Tekan **Commit changes**.

Cara ini tidak memeriksa file. Sebelum mengunggah, jalankan `npm run cek-paket` di laptop, atau periksa hasilnya di menu game setelah web diperbarui.

### Memeriksa paket tanpa mengunggah

```
npm run cek-paket
```

Setiap file muncul dengan tanda **OK** (jumlah soal, gratis atau Pro) atau **SALAH** (beserta alasannya).

## Ketentuan

- **Format**: file JSON hasil **Ekspor JSON** dari game, atau format yang sama (`tipe`, `soal`, `opsi`, `kunci`). Panduan formatnya ada di tab Impor.
- **Jumlah soal**: minimal 4 soal yang lengkap. Soal tanpa kunci atau dengan pilihan kurang dari 4 dilewati.
- **Nama file**: berisi huruf atau angka. Jangan memakai tanda `/ \ : * ? " < > |`. Dua file dengan nama yang hanya berbeda huruf besar-kecil atau tanda baca dianggap sama.
- **Mengganti nama atau menghapus file**: paket ikut berganti nama atau hilang dari menu. Guru yang sedang memilih paket itu kembali ke paket Campuran.
- **Memindahkan file dari `gratis` ke `pro`**: pengguna gratis tidak bisa memakai paket itu lagi.
- **Isi soal**: periksa soal dan kunci jawaban sebelum diunggah, terutama soal buatan AI. Pakai soal buatan sendiri atau yang boleh disebarkan. Jangan memasukkan data pribadi siswa.
- **Soal Pro tidak rahasia.** Isi semua paket, termasuk paket Pro, ikut terunduh bersama game. Orang yang paham pemrograman bisa membacanya, begitu pula siapa pun yang bisa membuka repositori GitHub. Folder `pro` hanya mengunci pemakaian di menu game.

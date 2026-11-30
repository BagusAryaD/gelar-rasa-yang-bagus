# Dashboard Kualitas Udara & Dampak Kesehatan Indonesia (2024-2026)

> **Top 5 (Finalis) - Cabang Dashboard Analysis, Gelar Rasa 2026**  
> Tema kompetisi: *"From Roots to Clarity, Revealing Meaningful Insight Through Data"*  
> Tim **yang bagus** (Universitas Negeri Jakarta)  
> [Ariya Zuhdi Ismail](https://www.linkedin.com/in/ariya-zuhdi-ismail-348202318/) · [Bagus Arya Dwipangga](https://www.bagusad.web.id/) · [Fabian Naufal Lidani](https://www.linkedin.com/in/fabiannaufal/)

Dashboard analitik interaktif untuk mengeksplorasi kualitas udara (`PM2.5`, kategori ISPU, polutan lain, dan faktor meteorologi) di **27 stasiun AQMS** serta keterkaitannya dengan data kunjungan aktual **27 rumah sakit rujukan di 21 provinsi** Indonesia pada periode **1 Januari 2024 - 14 Oktober 2026**.

---

## Latar Belakang & Tujuan

Mengacu pada studi kasus **Synthetic Metropolitan AQMS Dataset** Gelar Rasa 2026, proyek ini dirancang untuk menjawab empat pertanyaan utama:

1. **Di mana**: mengkaji disparitas beban partikulat antarstasiun dan antarpulau serta mengevaluasinya terhadap baku mutu harian nasional (**PP No. 22/2021** sebesar 55 µg/m³) dan **ISPU (Permen LHK No. 14/2020)**.
2. **Kapan**: mengidentifikasi puncak musiman, perbedaan hari kerja vs akhir pekan, pola diurnal 24 jam, dan episode kabut asap kritis.
3. **Mengapa**: menguji hubungan konsentrasi polutan (`PM2.5`, `PM10`, `SO2`, `NO2`, `O3`, `CO`) dengan kondisi meteorologi (`suhu`, `kelembapan`, `arah & kecepatan angin`), karakteristik kawasan, serta kedekatan jalan/lalu lintas.
4. **Dampak & Celah Pemantauan**: menelaah keterkaitan paparan `PM2.5` dengan kunjungan kesehatan (terutama kelompok rentan balita dan lansia) serta memetakan kelayakan sensor dan wilayah *blind spot* jaringan pemantauan.

---

## Cakupan Data & Pipeline Quality Control

Seluruh angka di dashboard dihasilkan secara otomatis melalui pipeline Python (`build_preview_data.py`), tanpa angka yang diketik manual di HTML:

- **Sumber data**: 33 berkas resmi kompetisi (27 berkas AQMS per jam, 1 berkas harian kasus kesehatan rumah sakit `HLT-01`, master `sites.csv`, `sensors.csv`, `hospitals.csv`, serta 2 berkas metadata).
- **Pembersihan & standarisasi**: **667.981 baris mentah** dari 27 stasiun AQMS disaring menjadi **599.185 baris lolos pemeriksaan mutu (89,7%)**, dengan konversi satuan `ppm` ke `µg/m³`.
- **Agregasi harian & kelayakan**: menghasilkan **27.486 hari-stasiun**, dengan **24.661 hari-stasiun layak** (syarat minimal 18 jam observasi valid per hari). Dua stasiun dengan keterbatasan data (`JMB-02` dan `MER-01`) dieksklusi dari agregasi nasional/pulau.

---

## Ringkasan Temuan Utama

- **Lonjakan 2026**: Rata-rata `PM2.5` nasional pada 1 Jan - 14 Okt 2026 mencapai **51,1 µg/m³** (`1,36x` periode yang sama pada 2024), dengan **19,7% hari-stasiun** melampaui baku mutu harian 55 µg/m³ dan **262 hari-stasiun** melampaui batas kategori Sangat Tidak Sehat (150,4 µg/m³).
- **Disparitas Wilayah**: Kalimantan mengalami krisis episodik (rata-rata 2026 **92,3 µg/m³**, P95 **420,2 µg/m³**, tertinggi di stasiun `SM2-01` Samarinda sebesar **155,5 µg/m³**), sedangkan Jawa menunjukkan pola paparan kronis harian (rata-rata **37,9 µg/m³**).
- **Pola Musiman & Diurnal**: Polusi memuncak pada Juli - Oktober (Oktober 2026 mencapai **151,8 µg/m³**) dan memiliki puncak harian pada pagi hari pukul **06.00 - 09.00**.
- **Faktor Kawasan & Korelasi**: Kawasan lahan gambut melonjak **2,03x baseline**; konsentrasi `PM2.5` berkorelasi sangat kuat dengan `PM10` (`r = 0,995`).
- **Beban Kesehatan & Blind Spot**: Pada periode 1 Jan - 14 Okt 2026 tercatat **283.224 kunjungan** respirasi dan kardiovaskular di 27 RS mitra (+7,4% dibanding periode sama 2025: 221.304 respirasi dan 61.920 kardiovaskular). Dari sisi infrastruktur, teridentifikasi **6 wilayah Indonesia Timur** (Bali, NTB, NTT, Maluku, Maluku Utara, dan sebagian besar Papua) yang belum memiliki stasiun pemantauan.

---

## Fitur Dashboard (7 Halaman Terintegrasi)

| Halaman | Fokus Analisis & Fitur Utama |
|---|---|
| **Ringkasan** | 4 KPI utama interaktif, peta hotspot nasional, tren bulanan lintas tahun, komposisi ISPU pulau, peringkat stasiun, dan kurva 24 jam |
| **Waktu** | Kalender harian `PM2.5`, heatmap jam x hari, kurva diurnal 5 kelas kawasan, heatmap bulan x pulau, dan episode >55 µg/m³ |
| **Stasiun** | Peta 27 stasiun, profil stasiun mendalam, perbandingan 2 stasiun (*Compare*), scatter kronis vs akut (mean vs P95), dan tabel 27 stasiun |
| **Sumber** | Perbandingan baseline vs 2026 per kelas lokasi, matriks korelasi antarpolutan, korelasi meteorologi, wind rose 16 arah angin, dan scatter faktor pemicu |
| **Kesehatan** | Tren kunjungan aktual tahunan & bulanan kelompok rentan (balita & lansia), analisis lag korelasi 0-14 hari, choropleth 21 provinsi, dan peringkat RS |
| **Jaringan** | Peta status 27 stasiun, komposisi mutu data (QC), matriks kelengkapan, identifikasi 6 wilayah *blind spot*, dan tabel pemeliharaan |
| **Metodologi** | Definisi KPI, aturan QC, *data contract*, sitasi regulasi, serta tautan profil penyusun (dapat dicari melalui kotak pencarian) |

Seluruh halaman terhubung ke **satu aturan filter global** (`Tanggal Acuan`, `Rentang: Hari / Bulan / Tahun / Semua`, `Pulau`, dan `Stasiun`) dengan sinkronisasi URL (`?page=...&date=...&range=...`) serta panel detail kontekstual di sisi kanan (desktop) / *bottom sheet* (mobile).

---

## Arsitektur Teknis

- **Zero-Build Native ES Modules** (`assets/js/`): 19 modul JavaScript terstruktur (`state.js`, `data-loader.js`, `range-engine.js`, `diurnal.js`, `shell.js`, `render.js`, `detail-core.js`, `detail-views.js`, `charts.js`, `maps.js`, `tip.js`, `main.js`, serta 7 modul halaman di `assets/js/pages/`) tanpa ketergantungan bundler atau `node_modules`.
- **Visualisasi & Peta Offline-Ready**: **ECharts 5.5.1** dan **MapLibre GL 4.7.1** di-vendor secara lokal dengan basemap GeoJSON provinsi (`data/geo/id_provinces.geojson`) tanpa memerlukan token/API key eksternal.
- **Tiered Loading & Background Prefetch** (`assets/js/data-loader.js`):
  - *Tier 1* memuat data inti halaman *Ringkasan* terlebih dahulu dengan tampilan *loading skeleton*.
  - *Tier 2* (`hourly_stations.json` dan `pollutants.json`) di-prefetch secara asinkron di *background* setelah *first paint* (dan dipastikan tersedia lewat `ensureData()` saat pengguna langsung membuka halaman *Stasiun*/*Sumber* atau memilih stasiun tertentu).

---

## Menjalankan Secara Lokal

Karena menggunakan Native ES Modules (`<script type="module">`), jalankan melalui HTTP server lokal:

```bash
python -m http.server 8765
```

Lalu buka `http://localhost:8765/` di browser.

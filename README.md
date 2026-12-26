# BlocklyPlotter

Matematik, fizik ve kimyadaki soyut kavramları bloklarla çizdiren ve sonucu plotter ile kâğıda aktaran öğrenme aracı.

## Çalıştırma

```bash
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

## Nasıl çalışır

Bloklar JavaScript'e çevrilir, program sanal plotter'da çalışır ve milimetre cinsinden çizgiler üretir.
Ekran, yazıcı, SVG ve G-code aynı çizgileri kullandığı için ekranda görülen ile kâğıda çıkan aynıdır.

- Varsayılan ölçekte 1 birim = 1 mm, (0, 0) kâğıdın ortasıdır. "Koordinat merkezi" bloğu bunu değiştirir.
- Açılar her yerde derecedir: 0 sağ, 90 yukarı.
- Yalnızca "başlayınca" bloğuna bağlı bloklar (ve işlevler) çalışır.
- Kâğıdın dışına taşan çizgiler plotter'a gönderilmez.

| Dosya | Görevi |
| --- | --- |
| `static/js/blocks/` | Blok tanımları, kod üretimi, araç kutusu, eski projelerin dönüştürülmesi |
| `static/js/engine/` | Sanal plotter, formül derleyici, yazı tipi, geometri, SVG ve G-code |
| `static/js/ui/` | Kâğıt görünümü, canlandırma, değişken paneli, USB bağlantısı |
| `static/js/runner.js` | Programı çalıştırma, durdurma ve hata yakalama |
| `static/js/landing/` | Tanıtım sayfası (`/`); çizimleri aynı sanal plotter üretir. Editör `/editor/` adresindedir |
| `static/js/app.js` | Bütün parçaları birleştiren giriş noktası |

## Plotter

"Kâğıda aktar → Plotter ile çiz" GRBL uyumlu makineler içindir. Doğrudan USB bağlantısı Chrome veya Edge ister;
diğer tarayıcılarda G-code dosyası indirilebilir. Kalem kaldırma/indirme komutları makineye göre ayarlanır.

## Testler

```bash
npm install
npm test
pytest
```

# Odak English — DEHB dostu İngilizce

A1'den C2'ye kadar, DEHB'li öğrenciler düşünülerek tasarlanmış bir İngilizce öğrenme programı.
Kurulum gerektirmez, sunucu ya da veritabanı yoktur; ilerleme tarayıcıda (localStorage) saklanır.

## Çalıştırma

Klasörde bir yerel sunucu başlatıp tarayıcıda açman yeterli:

```powershell
python -m http.server 5173
```

Sonra tarayıcıda: http://localhost:5173

> `index.html` dosyasına çift tıklayarak da açılır, ancak çevrimdışı mod (PWA) ve video için yerel sunucu gerekir.
> Mikrofonla telaffuz puanlaması Chrome ve Edge'de çalışır. Diğer tarayıcılarda "gölge okuma" moduna geçilir.

Firebase Hosting, GitHub Pages ya da Netlify gibi herhangi bir statik barındırmaya olduğu gibi yüklenebilir.

## İçerik

| Seviye | Ünite | Konular |
|---|---|---|
| A1 | 12 | to be, sayılar, a/an, aile, have got, geniş zaman, there is/are, can, şimdiki zaman, yiyecekler, hobiler |
| A2 | 10 | was/were, geçmiş zaman, karşılaştırma, going to/will, present perfect, must/should, zarflar, past continuous, alışveriş |
| B1 | 10 | for/since, perfect continuous, 1. ve 2. koşul, passive, relative clauses, reported speech, used to, gerund/infinitive, tahmin kipleri |
| B2 | 10 | past perfect, 3. ve karma koşul, wish, ileri passive, dolaylı sorular, future perfect, phrasal verbs, bağlaçlar, should have, collocations |
| C1 | 8 | inversion, cleft sentences, ileri koşullar, participle clauses, akademik üslup, hedging, deyimler, subjunctive |
| C2 | 6 | yakın anlamlılar, kalıp ifadeler, retorik, üslup geçişleri, akademik eşdizimler, argüman kurma |

Toplam **56 ünite, ~570 kelime, ~580 alıştırma, 56 mini hikâye** ve **49 okuma metni** ile çift dilli altyazılı bir video.

Her ünite 4–5 kısa adımdan oluşur: **Konuyu öğren → Kelimeler → Pratik → Oku & dinle → Ünite testi** (her biri ~3–5 dk).

## Birden çok öğrenci (profiller)

Aynı cihazı birden fazla kişi kullanabilir. Uygulama her açılışta **"Kim çalışıyor?"** ekranıyla başlar.
- Her profilin kendi ilerlemesi, kelime destesi, serisi, rozetleri ve ayarları vardır. Kimse başkasının ilerlemesini kendi oturumunda görmez.
- Profil değiştirmek için üst çubuktaki resme dokun, ya da Profil → 🔄 Profil değiştir.
- Bir profile isteğe bağlı 4 haneli PIN konabilir. Bu bir kardeş kilididir, gerçek güvenlik sağlamaz.
- Profil eklemek, adını/resmini değiştirmek ve silmek için seçim ekranındaki "✏️ Profilleri düzenle" kullanılır.
- Eski tek kişilik kayıt varsa ilk açılışta otomatik olarak bir profile taşınır.
- Veriler: profil listesi `odak-english-profiles`, her profilin verisi `odak-english-p-<id>` anahtarında, açık oturum `sessionStorage`'da tutulur.

## DEHB dostu özellikler

- **Tek bir sonraki adım:** Ana sayfadaki büyük düğme hep sıradaki adımı gösterir, karar vermen gerekmez.
- **Minik adımlar** ve her adımın yanında tahmini süre; "Sadece 2 dakikam var" modu.
- **Anında geri bildirim**, XP, ⚡ doğru serisi bonusları, rozetler, konfeti.
- **Ceza yok:** Kilitli ünite yok. Yanlış sorular sonda tekrar gelir. Seri koruyucu kazanılır.
- **Odak araçları:** 5/10/15/25 dk odak zamanlayıcısı, mola önerileri, kahverengi, pembe ve beyaz gürültü ile yağmur sesi.
- **Okuma destekleri:** biyonik okuma, okuma cetveli, yazı boyutu ayarı, cümle cümle vurgulayarak sesli okuma, kelimeye dokununca anlamını görme.
- **Görünüm:** Sakin tema, koyu tema, Lexend ve Atkinson Hyperlegible yazı tipleri, geniş satır aralığı, hareketi azaltma.
- **Aralıklı tekrar (Leitner)** ile kelime destesi ve hatalarını ayrıca çalışma.
- **Konuşma pratiği:** mikrofonla telaffuz puanı ya da gölge okuma.
- Klavye kısayolları: <kbd>1</kbd>–<kbd>4</kbd> ile seçenek seçilir, <kbd>Enter</kbd> ile devam edilir, <kbd>Esc</kbd> ile çıkılır.

## Dosya yapısı

```
index.html          Uygulama kabuğu
css/app.css         Tasarım sistemi (temalar, bileşenler)
js/core.js          Durum, aralıklı tekrar, ses (TTS/STT), odak araçları
js/engine.js        Alıştırma üretimi ve ders oynatıcısı
js/views.js         Ekranlar ve yönlendirme
js/data/a1.js…c2.js Müfredat (düzenlemesi kolay, düz veri)
js/data/readings.js Okuma metinleri + video altyazısı
sw.js, manifest.json Çevrimdışı çalışma / uygulama olarak yükleme
eski-surum/         Önceki sürümün dokunulmamış yedeği
```

## İçerik eklemek

`js/data/*.js` dosyalarında her ünite bir `U({...})` çağrısıdır. Alıştırmalar tek satırlık metinlerdir:

```
f|She ___ happy.|is|am;are|açıklama    boşluk doldur (doğru | yanlışlar | isteğe bağlı açıklama)
c|Yönerge|Doğru cümle|Yanlış1;Yanlış2   doğru olanı seç
o|English sentence.|Türkçesi           kelimeleri sırala
t|Türkçe cümle|English answer;alt      çevir ve yaz
```

İçerik değiştirdiğinde `sw.js` içindeki `CACHE` sürümünü artır ki kullanıcılar güncel hali alsın.

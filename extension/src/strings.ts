export const s = {
  button: 'Oyuna ekle',
  notFound: 'Bu sayfada ilan bulunamadı',
  photos: (done: number, total: number) => `Fotoğraflar ${done}/${total}…`,
  uploading: (done: number, total: number) => `Yükleniyor ${done}/${total}…`,
  creating: 'Taslak hazırlanıyor…',
  done: (skipped = 0, truncated = 0) => {
    const parts = [skipped > 0 && `${skipped} fotoğraf atlandı`, truncated > 0 && `${truncated} fotoğraf sınır nedeniyle alınmadı`].filter(Boolean);
    return ['Taslak açıldı', ...parts].join(' · ');
  },
  errReload: 'Sayfayı yenileyin',
  errAuth: 'Ayarlar: anahtar hatalı',
  errSettings: 'Ayarlar: site adresi ve anahtar girilmeli',
  errPhoto: 'Fotoğraf indirilemedi',
  errNoPhotos: 'Desteklenen fotoğraf yok',
  errSign: 'Yükleme izni alınamadı',
  errUpload: 'Yükleme başarısız. Ayarlar: Supabase adresi izni verilmiş mi?',
  errCreate: 'Taslak oluşturulamadı',
  errBusy: 'Başka bir ekleme sürüyor',
  errTimeout: 'Zaman aşımı, tekrar deneyin',
  errNetwork: 'Bağlantı hatası',
  optTitle: 'Oyuna ekle ayarları',
  optSite: 'Oyun sitesi adresi',
  optToken: 'Yönetici anahtarı',
  optSupabase: 'Supabase adresi (isteğe bağlı)',
  optSave: 'Kaydet',
  optSaved: 'Kaydedildi',
  optDenied: 'İzin verilmedi, kaydedilmedi',
  optBadUrl: 'Geçersiz adres (https gerekli; http yalnızca localhost / 127.0.0.1)',
  optError: 'Kaydedilemedi',
} as const;

export function errorMessage(code: string): string {
  switch (code) {
    case 'auth': return s.errAuth;
    case 'settings': return s.errSettings;
    case 'photo': return s.errPhoto;
    case 'nophotos': return s.errNoPhotos;
    case 'sign': return s.errSign;
    case 'upload': return s.errUpload;
    case 'busy': return s.errBusy;
    case 'timeout': return s.errTimeout;
    case 'create': return s.errCreate;
    default: return s.errNetwork;
  }
}

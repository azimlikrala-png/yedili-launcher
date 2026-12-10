// Yedili Launcher ayarlari. Burada SIR (veritabani sifresi vb.) YOKTUR.
module.exports = {
  // Vercel'e yukledigin API'nin adresi (api/ klasoru). Sonunda / olmasin.
  API_URL: 'https://yedili-api.vercel.app',

  SERVER_NAME: 'YediliNETWORK',
  SERVER_IP: 'yedilinw.mangoohost.live',

  // Gosterilecek surum araligi
  MIN_RELEASE: '1.21.5',
  MAX_SERIES: 26.3,

  // Microsoft girisi icin kendi Azure Client ID'n varsa buraya yaz.
  // Bos birakirsan msmc'nin varsayilan kimligi kullanilir.
  MS_CLIENT_ID: '',

  DEFAULT_RAM_MB: 4096
};

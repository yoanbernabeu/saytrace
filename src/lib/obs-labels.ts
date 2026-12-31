// Names of the menus and buttons in OBS, as OBS writes them in each language. Taken from the locale files of OBS 33.
export type ObsLabels = [tools: string, settings: string, enable: string, show: string, password: string, copy: string, apply: string];

const ENGLISH: ObsLabels = ["Tools", "WebSocket Server Settings", "Enable WebSocket server", "Show Connect Info", "Server Password", "Copy", "Apply"];
const LABELS: Record<string, ObsLabels> = {
  "af-ZA": ["Tools", "WebSocket-bedienerinstellings", "Aktiveer WebSocket-diens", "Show Connect Info", "Bedienerwagwoord", "Kopieer", "Pas toe"],
  "ar-SA": ["أدوات", "إعدادات خادم WebSocket", "تمكين خادم WebSocket", "إظهار معلومات الاتصال", "كلمة مرور الخادم", "نسخ", "تطبيق"],
  "az-AZ": ["Alətlər", "WebSocket Server Parametrləri", "WebSocket serverini aktiv et", "Qoşulma Məlumatını Göstər", "Server Şifri", "Kopyala", "Tətbiq et"],
  "be-BY": ["Інструменты", "Налады сервера WebSocket", "Уключыць сервер WebSocket", "Паказаць звесткі пра злучэнне", "Пароль сервера", "Скапіяваць", "Ужыць"],
  "ca-ES": ["Eines", "Configuració del servidor WebSocket", "Habilita el servidor WebSocket", "Mostra la informació de connexió", "Contrasenya", "Copia", "Aplica"],
  "cs-CZ": ["Nástroje", "Nastavení WebSocket serveru", "Povolit WebSocketový server", "Zobrazit info o připojení", "Heslo serveru", "Kopírovat", "Použít"],
  "da-DK": ["Værktøjer", "WebSocket-serverindstillinger", "Aktivér WebSocket-server", "Vis forbindelsesinfo", "Serveradgangskode", "Kopiér", "Anvend"],
  "de-DE": ["Werkzeuge", "WebSocket-Servereinstellungen", "WebSocket-Server aktivieren", "Verbindungsinformationen anzeigen", "Serverpasswort", "Kopieren", "Übernehmen"],
  "el-GR": ["Εργαλεία", "Ρυθμίσεις Διακομιστή WebSocket", "Ενεργοποίηση διακομιστή WebSocket", "Εμφάνιση Πληροφοριών Σύνδεσης", "Κωδικός Διακομιστή", "Αντιγραφή", "Εφαρμογή"],
  "es-ES": ["Herramientas", "Ajustes del servidor WebSocket", "Habilitar servidor WebSocket", "Mostrar información de conexión", "Contraseña del servidor", "Copiar", "Aplicar"],
  "et-EE": ["Tööriistad", "WebSocket serveri seaded", "Luba WebSocket server", "Näita ühenduse infot", "Serveri salasõna", "Kopeeri", "Rakenda"],
  "eu-ES": ["Tresnak", "WebSocket Server Settings", "WebSocket zerbitzaria gaitu", "Konexio-informazioa erakutsi", "Zerbitzari pasahitza", "Kopiatu", "Aplikatu"],
  "fa-IR": ["ابزارها", "تنظیمات سرور سوکت وب", "سرور سوکت وب را فعال کنید", "نمایش اطلاعات اتصال", "رمز سرور", "رونوشت‌", "اعمال"],
  "fi-FI": ["Työkalut", "WebSocket-palvelimen asetukset", "Ota WebSocket-palvelin käyttöön", "Näytä yhteyden tiedot", "Palvelimen salasana", "Kopioi", "Käytä"],
  "fil-PH": ["Mga Kasangkapan", "Mga Setting Ng WebSocket Server", "Paganahin ang WebSocket server", "Ipakita ang Impormasyon sa Pagkonekta", "Password ng server", "Kopyahin", "I-apply"],
  "fr-FR": ["Outils", "Paramètres du serveur WebSocket", "Activer le serveur WebSocket", "Afficher les informations de connexion", "Mot de passe du serveur", "Copier", "Appliquer"],
  "gl-ES": ["Ferramentas", "Configuración do servidor WebSocket", "Activar servidor WebSocket", "Mostrar información de conexión", "Contrasinal do Servidor", "Copiar", "Aplicar"],
  "he-IL": ["כלים", "הגדרות שרת WebSocket", "הפעלת שרת WebSocket", "הצגת מידע חיבור", "סיסמת שרת", "העתקה", "החל"],
  "hi-IN": ["टूल्स", "वेबसॉकेट सर्वर सेटिंग्स", "WebSocket सर्वर सक्षम करें", "कनेक्ट जानकारी दिखाएं", "सर्वर का पासवर्ड", "प्रतिलिपि", "लागू करें"],
  "hr-HR": ["Alati", "Postavke servera WebSocket", "Omogući WebSocket poslužitelj", "Prikaži informacije o povezivanju", "Lozinka servera", "Kopiraj", "Primijeni"],
  "hu-HU": ["Eszközök", "WebSocket-kiszolgáló beállításai", "WebSocket-kiszolgáló engedélyezése", "Kapcsolódási információ megjelenítése", "Kiszolgáló jelszava", "Másolás", "Alkalmaz"],
  "hy-AM": ["Գործիքներ", "WebSocket Սպասարկչի Կարգավորումները", "Միացնել WebSocket սերվերը", "Ցույց տալ կապի մանրամասները", "Սերվերի գաղտնաբառը", "Պատճենել", "Կիրառել"],
  "id-ID": ["Alat", "Pengaturan Server WebSocket", "Aktifkan server WebSocket", "Tampilkan Informasi Koneksi", "Kata Sandi Server", "Salin", "Terapkan"],
  "it-IT": ["Strumenti", "Impostazioni server WebSocket", "Abilita il server WebSocket", "Visualizza informazioni di connessione", "Password server", "Copia", "Applica"],
  "ja-JP": ["ツール", "WebSocket サーバー設定", "WebSocketサーバーを有効にする", "接続情報を表示", "サーバーパスワード", "コピー", "適用"],
  "ka-GE": ["ხელსაწყოები", "WebSocket-სერვერის პარამეტრები", "WebSocket-სერვერის ჩართვა", "კავშირის შესახებ", "სერვერის პაროლი", "ასლი", "მიღება"],
  "kab-KAB": ["Ifecka", "Iɣewwaṛen n uqeddac n WebSocket", "Rmed aqeddac WebSocket", "Sken talɣut n tuqqna", "Awal n uɛeddi n uqeddac", "Nɣel", "Snes"],
  "kmr-TR": ["Alav", "Sazkariyên rajekar a WebSocket", "Rajekarê WebSocket çalak bike", "Zanyariyên girêdanê nîşan bide", "Borînpeyva rajekar", "Jê bigire", "Bisepîne"],
  "ko-KR": ["도구", "WebSocket 서버 설정", "WebSocket 서버 사용", "서버 정보 표시", "서버 비밀번호", "복사", "적용"],
  "lo-LA": ["ເຄື່ອງມື", "ການຕັ້ງຄ່າເຊີບເວີ WebSocket", "ເປີດໃຊ້ງານເຊີບເວີ WebSocket", "ສະແດງຂໍ້ມູນການເຊື່ອມຕໍ່", "ລະຫັດຜ່ານເຊີບເວີ", "ກັອບປີ້", "ນຳໃຊ້"],
  "ms-MY": ["Alatan", "Tetapan Pelayan WebSocket", "Benarkan pelayan WebSocket", "Tunjuk Maklumat Sambungan", "Kata Laluan Pelayan", "Salin", "Terap"],
  "nl-NL": ["Tools", "WebSocket Server Instellingen", "WebSocket server inschakelen", "Toon verbindingsinformatie", "Serverwachtwoord", "Kopiëren", "Toepassen"],
  "pl-PL": ["Narzędzia", "Ustawienia serwera WebSocket", "Włącz serwer WebSocket", "Pokaż informacje połączenia", "Hasło serwera", "Kopiuj", "Zastosuj"],
  "pt-BR": ["Ferramentas", "Configurações do servidor WebSocket", "Ativar servidor WebSocket", "Mostrar informações da conexão", "Senha do servidor", "Copiar", "Aplicar"],
  "pt-PT": ["Ferramentas", "Definições do servidor WebSocket", "Ativar servidor WebSocket", "Mostrar informações de conexão", "Senha do servidor", "Copiar", "Aplicar"],
  "ro-RO": ["Unelte", "Setări pentru server WebSocket", "Activează serverul WebSocket", "Afișează informațiile conexiunii", "Parola serverului", "Copiază", "Aplică"],
  "ru-RU": ["Сервис", "Настройки сервера WebSocket", "Включить сервер WebSocket", "Показать сведения о подключении", "Пароль сервера", "Копировать", "Применить"],
  "sk-SK": ["Nástroje", "Serverové nastavenia WebSocket", "Zapnúť WebSocket server", "Zobraziť info pripojenia", "Serverové heslo", "Kopírovať", "Použiť"],
  "sl-SI": ["Orodja", "Nastavitve strežnika WebSocket", "Omogoči strežnik WebSocket", "Pokaži podatke o povezavi", "Geslo strežnika", "Kopiraj", "Uporabi"],
  "sq-AL": ["Tools", "WebSocket Server Settings", "Aktivizo serverin Websocket", "Shfaq Info-t e Lidhjes", "Server Password", "Kopjo", "Aplikoni"],
  "sr-SP": ["Алати", "Подешавања WebSocket сервера", "Омогући WebSocket сервер", "Прикажи информације о повезивању", "Лозинка сервера", "Копирај", "Примени"],
  "sv-SE": ["Verktyg", "WebSocket-serverinställningar", "Aktivera WebSocket-server", "Visa anslutningsinformation", "Serverlösenord", "Kopiera", "Verkställ"],
  "th-TH": ["เครื่องมือ", "การตั้งค่าเซิร์ฟเวอร์ WebSocket", "เปิดใช้งานเซิร์ฟเวอร์ WebSocket", "แสดงข้อมูลการเชื่อมต่อ", "รหัสผ่านเซิร์ฟเวอร์", "คัดลอก", "นำไปใช้"],
  "tr-TR": ["Araçlar", "WebSocket Suncusu Ayarları", "WebSocket sunucuyu etkinleştir", "Bağlanma Bilgilerini Göster", "Sunucu Parolası", "Kopyala", "Uygula"],
  "ug-CN": ["قورال", "WebSocket مۇلازىمېتىر تەڭشىكى", "WebSocket مۇلازىمېتىرنى قوزغىتىدۇ", "باغلىنىش ئۇچۇرىنى كۆرسەت", "مۇلازىمېتىر ئىم", "كۆچۈر", "قوللان"],
  "uk-UA": ["Інструменти", "Налаштування WebSocket сервера", "Увімкнути сервер WebSocket", "Показати відомості про з'єднання", "Пароль сервера", "Скопіювати", "Застосувати"],
  "vi-VN": ["Công cụ", "Cài đặt máy chủ WebSocket", "Bật máy chủ WebSocket", "Hiện thông tin kết nối", "Mật khẩu máy chủ", "Copy", "Áp dụng"],
  "zh-CN": ["工具", "WebSocket 服务器设置", "开启 WebSocket 服务器", "显示连接信息", "服务器密码", "复制", "应用"],
  "zh-TW": ["工具", "WebSocket 伺服器設定", "啟用 WebSocket 伺服器", "顯示連線資訊", "伺服器密碼", "複製", "套用"],
};

/** OBS follows the system language, and so does the browser most of the time. */
export function obsLabels(tag: string): { lang: string; labels: ObsLabels } {
  const locale = new Intl.Locale(tag), full = locale.maximize();
  if (locale.language === 'en') return { lang: 'en', labels: ENGLISH };
  const lang = [tag, `${full.language}-${full.region}`].find((l) => LABELS[l]) ?? Object.keys(LABELS).find((l) => l.split('-')[0] === locale.language);
  return lang ? { lang, labels: LABELS[lang] } : { lang: 'en', labels: ENGLISH };
}

class L {
  final String lang;
  const L(this.lang);

  static const List<String> supported = ['de', 'en', 'ar'];

  static const Map<String, List<String>> _strings = {
    'appName': ['HalalMap', 'HalalMap', 'حلال ماب'],
    'tabMap': ['Karte', 'Map', 'الخريطة'],
    'tabDiscover': ['Entdecken', 'Discover', 'اكتشف'],
    'tabFavorites': ['Favoriten', 'Favorites', 'المفضلة'],
    'tabSettings': ['Einstellungen', 'Settings', 'الإعدادات'],
    'searchHint': ['Name, Stadt, PLZ, Küche', 'Name, city, postal code, cuisine', 'الاسم، المدينة، الرمز البريدي'],
    'filters': ['Filter', 'Filters', 'الفلاتر'],
    'filterCategory': ['Kategorie', 'Category', 'الفئة'],
    'filterDistance': ['Entfernung', 'Distance', 'المسافة'],
    'filterOpenNow': ['Jetzt geöffnet', 'Open now', 'مفتوح الآن'],
    'filterCertified': ['Zertifiziert', 'Certified', 'معتمد'],
    'filterNoAlcohol': ['Kein Alkohol', 'No alcohol', 'بدون كحول'],
    'filterNoPork': ['Kein Schweinefleisch', 'No pork', 'بدون لحم خنزير'],
    'reset': ['Zurücksetzen', 'Reset', 'إعادة تعيين'],
    'apply': ['Anwenden', 'Apply', 'تطبيق'],
    'all': ['Alle', 'All', 'الكل'],
    'results': ['Ergebnisse', 'Results', 'النتائج'],
    'resultCount': ['Standorte', 'places', 'أماكن'],
    'noResults': ['Keine Standorte gefunden', 'No places found', 'لا توجد أماكن'],
    'noResultsHint': ['Passe Suche oder Filter an.', 'Adjust your search or filters.', 'عدّل البحث أو الفلاتر.'],
    'km': ['km', 'km', 'كم'],
    'openNow': ['Jetzt geöffnet', 'Open now', 'مفتوح الآن'],
    'closed': ['Geschlossen', 'Closed', 'مغلق'],
    'hoursUnknown': ['Öffnungszeiten unbekannt', 'Opening hours unknown', 'أوقات العمل غير معروفة'],
    'closedToday': ['Heute geschlossen', 'Closed today', 'مغلق اليوم'],
    'halalVerified': ['Halal geprüft', 'Halal verified', 'حلال معتمد'],
    'halalPending': ['Prüfung ausstehend', 'Review pending', 'قيد المراجعة'],
    'halalRecheck': ['Erneute Prüfung', 'Re-check needed', 'يحتاج إعادة تحقق'],
    'halalDisabled': ['Deaktiviert', 'Disabled', 'معطّل'],
    'lastChecked': ['Zuletzt geprüft', 'Last checked', 'آخر تحقق'],
    'certificate': ['Zertifikat', 'Certificate', 'الشهادة'],
    'certIssuer': ['Ausgestellt von', 'Issued by', 'صادرة عن'],
    'certValidUntil': ['Gültig bis', 'Valid until', 'صالحة حتى'],
    'alcohol': ['Alkohol', 'Alcohol', 'الكحول'],
    'pork': ['Schweinefleisch', 'Pork', 'لحم الخنزير'],
    'yes': ['Ja', 'Yes', 'نعم'],
    'no': ['Nein', 'No', 'لا'],
    'unknown': ['Unbekannt', 'Unknown', 'غير معروف'],
    'routeStart': ['Route starten', 'Start route', 'ابدأ الطريق'],
    'saveFavorite': ['Als Favorit speichern', 'Save as favorite', 'حفظ في المفضلة'],
    'removeFavorite': ['Favorit entfernen', 'Remove favorite', 'إزالة من المفضلة'],
    'moreInfo': ['Weitere Informationen', 'More information', 'مزيد من المعلومات'],
    'call': ['Anrufen', 'Call', 'اتصال'],
    'website': ['Website', 'Website', 'الموقع'],
    'reportError': ['Fehler melden', 'Report an error', 'أبلغ عن خطأ'],
    'reportHint': ['Was ist falsch an diesem Eintrag?', 'What is wrong with this entry?', 'ما الخطأ في هذا الإدخال؟'],
    'reportSent': ['Danke, die Meldung ist angekommen.', 'Thanks, your report was received.', 'شكراً، تم استلام بلاغك.'],
    'send': ['Senden', 'Send', 'إرسال'],
    'cancel': ['Abbrechen', 'Cancel', 'إلغاء'],
    'openingHours': ['Öffnungszeiten', 'Opening hours', 'أوقات العمل'],
    'description': ['Beschreibung', 'Description', 'الوصف'],
    'contact': ['Kontakt', 'Contact', 'الاتصال'],
    'address': ['Adresse', 'Address', 'العنوان'],
    'cuisine': ['Küchenrichtung', 'Cuisine', 'نوع المطبخ'],
    'distance': ['Entfernung', 'Distance', 'المسافة'],
    'favoritesEmpty': ['Noch keine Favoriten', 'No favorites yet', 'لا مفضلات بعد'],
    'favoritesEmptyHint': ['Tippe auf das Herz bei einem Standort.', 'Tap the heart on a place to save it.', 'اضغط على القلب لحفظ مكان.'],
    'sortBy': ['Sortieren', 'Sort', 'ترتيب'],
    'sortDistance': ['Entfernung', 'Distance', 'المسافة'],
    'sortName': ['Name', 'Name', 'الاسم'],
    'sortCity': ['Stadt', 'City', 'المدينة'],
    'language': ['Sprache', 'Language', 'اللغة'],
    'languageSystem': ['Systemsprache', 'System language', 'لغة النظام'],
    'german': ['Deutsch', 'German', 'الألمانية'],
    'english': ['Englisch', 'English', 'الإنجليزية'],
    'arabic': ['Arabisch', 'Arabic', 'العربية'],
    'theme': ['Darstellung', 'Appearance', 'المظهر'],
    'themeSystem': ['Systemeinstellung', 'System', 'النظام'],
    'light': ['Hell', 'Light', 'فاتح'],
    'dark': ['Dunkel', 'Dark', 'داكن'],
    'serverUrl': ['Server-Adresse', 'Server address', 'عنوان الخادم'],
    'serverUrlHint': ['Leer lassen für Demo-Daten', 'Leave empty to use demo data', 'اتركه فارغًا لبيانات تجريبية'],
    'save': ['Speichern', 'Save', 'حفظ'],
    'saved': ['Gespeichert', 'Saved', 'تم الحفظ'],
    'about': ['Über die App', 'About', 'حول التطبيق'],
    'version': ['Version', 'Version', 'الإصدار'],
    'privacy': ['Datenschutz', 'Privacy', 'الخصوصية'],
    'imprint': ['Impressum', 'Legal notice', 'بيانات الناشر'],
    'contactUs': ['Kontakt aufnehmen', 'Contact us', 'اتصل بنا'],
    'dataSource': ['Datenquelle', 'Data source', 'مصدر البيانات'],
    'demoData': ['Demo-Daten', 'Demo data', 'بيانات تجريبية'],
    'demoBanner': ['Demo-Daten – keine echten Betriebe', 'Demo data – not real businesses', 'بيانات تجريبية – ليست أماكن حقيقية'],
    'offlineBanner': ['Keine Verbindung zum Server', 'No connection to the server', 'لا اتصال بالخادم'],
    'retry': ['Erneut versuchen', 'Retry', 'إعادة المحاولة'],
    'citySelect': ['Stadt wählen', 'Choose a city', 'اختر مدينة'],
    'citySelectHint': ['Ohne Standortfreigabe kannst du eine Stadt wählen.', 'Without location access you can pick a city.', 'بدون الوصول إلى الموقع يمكنك اختيار مدينة.'],
    'useMyLocation': ['Mein Standort', 'My location', 'موقعي'],
    'locationDenied': ['Standort nicht verfügbar', 'Location not available', 'الموقع غير متاح'],
    'locationDeniedHint': ['Du kannst die App ohne Standort nutzen und eine Stadt wählen.', 'You can use the app without location and pick a city.', 'يمكنك استخدام التطبيق دون الموقع واختيار مدينة.'],
    'nearby': ['In der Nähe', 'Nearby', 'قريب'],
    'loading': ['Wird geladen …', 'Loading …', 'جار التحميل …'],
    'errorLoading': ['Daten konnten nicht geladen werden', 'Could not load data', 'تعذر تحميل البيانات'],
    'mapView': ['Karte', 'Map', 'الخريطة'],
    'listView': ['Liste', 'List', 'القائمة'],
    'demoBadge': ['Demo', 'Demo', 'تجريبي'],
    'today': ['Heute', 'Today', 'اليوم'],
    'social': ['Social Media', 'Social media', 'شبكات التواصل'],
    'priceRange': ['Preisniveau', 'Price range', 'مستوى السعر'],
    'filterRadius': ['Radius', 'Radius', 'نطاق'],
    'customRadius': ['Eigener Radius', 'Custom radius', 'نطاق مخصص'],
    'showOnMap': ['Auf Karte zeigen', 'Show on map', 'اعرض على الخريطة'],
    'photoGallery': ['Bilder', 'Photos', 'الصور'],
    'notifications': ['Benachrichtigungen', 'Notifications', 'الإشعارات'],
    'notificationsWhy': ['Neue geprüfte Halal-Standorte in deiner Nähe. Kein Konto, kein Tracking.', 'New verified halal places nearby. No account, no tracking.', 'أماكن حلال معتمدة جديدة قريبة منك. بدون حساب وبدون تتبع.'],
    'notificationsOn': ['Benachrichtigungen aktiv', 'Notifications active', 'الإشعارات مفعّلة'],
    'notificationsOff': ['Benachrichtigungen aus', 'Notifications off', 'الإشعارات متوقفة'],
    'notificationsSetup': ['Push ist in dieser App-Version nicht eingerichtet (Firebase-Werte fehlen beim Build).', 'Push is not set up in this build (Firebase values missing).', 'الإشعارات غير مهيأة في هذا الإصدار.'],
    'consentTitle': ['Benachrichtigungen einschalten?', 'Turn on notifications?', 'تفعيل الإشعارات؟'],
    'consentText': ['Gespeichert werden nur eine Gerätekennung, deine App-Sprache, der eingestellte Radius und optional die gewählte Stadt. Kein Name, keine E-Mail, keine dauerhafte Standortverfolgung. Du kannst das jederzeit wieder abschalten.', 'Only a device token, your app language, the chosen radius and optionally the selected city are stored. No name, no email, no permanent location tracking. You can turn it off anytime.', 'يُخزَّن فقط معرّف الجهاز ولغة التطبيق والنطاق المختار وربما المدينة. بدون اسم أو بريد إلكتروني أو تتبع دائم للموقع.'],
    'enable': ['Einschalten', 'Turn on', 'تفعيل'],
    'radiusLabel': ['Radius für Meldungen', 'Radius for alerts', 'نطاق التنبيهات'],
    'deviceRegistered': ['Gerät ist für Meldungen angemeldet', 'Device is registered for alerts', 'الجهاز مسجل للتنبيهات'],
    'deviceRegisterFailed': ['Anmeldung fehlgeschlagen', 'Registration failed', 'فشل التسجيل'],
    'disconnectDevice': ['Gerät abmelden', 'Unregister device', 'إلغاء تسجيل الجهاز'],
    'notificationCity': ['Stadt für Meldungen', 'City for alerts', 'مدينة التنبيهات'],
    'legalNote': ['Angaben ohne Gewähr. Geprüfte Einträge werden regelmäßig kontrolliert.', 'Information without guarantee. Verified entries are checked regularly.', 'المعلومات دون ضمان. يتم مراجعة الإدخالات المعتمدة بانتظام.'],
  };

  static const List<String> weekdaysDe = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  static const List<String> weekdaysEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  static const List<String> weekdaysAr = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];

  String t(String key) {
    final entry = _strings[key];
    if (entry == null) return key;
    switch (lang) {
      case 'en':
        return entry[1];
      case 'ar':
        return entry[2];
      default:
        return entry[0];
    }
  }

  String weekday(int weekdayIndex) {
    // 1 = Montag ... 7 = Sonntag
    final i = (weekdayIndex - 1) % 7;
    switch (lang) {
      case 'en':
        return weekdaysEn[i];
      case 'ar':
        return weekdaysAr[i];
      default:
        return weekdaysDe[i];
    }
  }

  String categoryName(String key, Map<String, Map<String, String>> names) {
    final entry = names[key];
    if (entry == null) return key;
    return entry[lang] ?? entry['de'] ?? key;
  }

  bool get isRtl => lang == 'ar';
}

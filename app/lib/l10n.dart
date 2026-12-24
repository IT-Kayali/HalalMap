class L {
  final String lang;
  const L(this.lang);

  static const List<String> supported = ['ar', 'de', 'en', 'fr'];

  static const Map<String, List<String>> _strings = {
    'appName': ['HalalMap', 'HalalMap', 'حلال ماب', 'HalalMap'],
    'tabMap': ['Karte', 'Map', 'الخريطة', 'Carte'],
    'tabDiscover': ['Entdecken', 'Discover', 'اكتشف', 'Découvrir'],
    'tabFavorites': ['Favoriten', 'Favorites', 'المفضلة', 'Favoris'],
    'tabSettings': ['Einstellungen', 'Settings', 'الإعدادات', 'Réglages'],
    'searchHint': ['Name, Stadt, PLZ, Küche', 'Name, city, postal code, cuisine', 'الاسم، المدينة، الرمز البريدي', 'Nom, ville, code postal, cuisine'],
    'filters': ['Filter', 'Filters', 'الفلاتر', 'Filtres'],
    'filterCategory': ['Kategorie', 'Category', 'الفئة', 'Catégorie'],
    'filterDistance': ['Entfernung', 'Distance', 'المسافة', 'Distance'],
    'filterOpenNow': ['Jetzt geöffnet', 'Open now', 'مفتوح الآن', 'Ouvert maintenant'],
    'filterCertified': ['Zertifiziert', 'Certified', 'معتمد', 'Certifié'],
    'filterNoAlcohol': ['Kein Alkohol', 'No alcohol', 'بدون كحول', 'Sans alcool'],
    'filterNoPork': ['Kein Schweinefleisch', 'No pork', 'بدون لحم خنزير', 'Sans porc'],
    'reset': ['Zurücksetzen', 'Reset', 'إعادة تعيين', 'Réinitialiser'],
    'apply': ['Anwenden', 'Apply', 'تطبيق', 'Appliquer'],
    'all': ['Alle', 'All', 'الكل', 'Tous'],
    'results': ['Ergebnisse', 'Results', 'النتائج', 'Résultats'],
    'resultCount': ['Standorte', 'places', 'أماكن', 'lieux'],
    'noResults': ['Keine Standorte gefunden', 'No places found', 'لا توجد أماكن', 'Aucun lieu trouvé'],
    'noResultsHint': ['Passe Suche oder Filter an.', 'Adjust your search or filters.', 'عدّل البحث أو الفلاتر.', 'Modifiez la recherche ou les filtres.'],
    'km': ['km', 'km', 'كم', 'km'],
    'openNow': ['Jetzt geöffnet', 'Open now', 'مفتوح الآن', 'Ouvert maintenant'],
    'closed': ['Geschlossen', 'Closed', 'مغلق', 'Fermé'],
    'hoursUnknown': ['Öffnungszeiten unbekannt', 'Opening hours unknown', 'أوقات العمل غير معروفة', 'Horaires inconnus'],
    'closedToday': ['Heute geschlossen', 'Closed today', 'مغلق اليوم', 'Fermé aujourd\'hui'],
    'halalVerified': ['Halal geprüft', 'Halal verified', 'حلال معتمد', 'Halal vérifié'],
    'halalPending': ['Prüfung ausstehend', 'Review pending', 'قيد المراجعة', 'Vérification en attente'],
    'halalRecheck': ['Erneute Prüfung', 'Re-check needed', 'يحتاج إعادة تحقق', 'Nouvelle vérification requise'],
    'halalDisabled': ['Deaktiviert', 'Disabled', 'معطّل', 'Désactivé'],
    'lastChecked': ['Zuletzt geprüft', 'Last checked', 'آخر تحقق', 'Dernière vérification'],
    'certificate': ['Zertifikat', 'Certificate', 'الشهادة', 'Certificat'],
    'certIssuer': ['Ausgestellt von', 'Issued by', 'صادرة عن', 'Délivré par'],
    'certValidUntil': ['Gültig bis', 'Valid until', 'صالحة حتى', 'Valable jusqu\'au'],
    'alcohol': ['Alkohol', 'Alcohol', 'الكحول', 'Alcool'],
    'pork': ['Schweinefleisch', 'Pork', 'لحم الخنزير', 'Porc'],
    'slaughter': ['Schlachtung', 'Slaughter', 'الذبح', 'Abattage'],
    'slaughter_unstunned': ['ohne Betäubung', 'without stunning', 'بدون صعق', 'sans étourdissement'],
    'slaughter_stunned': ['mit Betäubung', 'with stunning', 'مع الصعق', 'avec étourdissement'],
    'slaughter_mixed': ['beides im Angebot', 'both available', 'الاثنان متوفران', 'les deux'],
    'slaughter_no_meat': ['kein Fleisch im Angebot', 'no meat sold', 'لا يُباع لحم', 'pas de viande'],
    'filterUnstunned': ['Nur ohne Betäubung geschlachtet', 'Only slaughtered without stunning', 'فقط ذبح بدون صعق', 'Uniquement abattage sans étourdissement'],
    'filterIssuer': ['Zertifiziert von', 'Certified by', 'مُعتمد من', 'Certifié par'],
    'filterIssuerAll': ['alle', 'all', 'الكل', 'tous'],
    'yes': ['Ja', 'Yes', 'نعم', 'Oui'],
    'no': ['Nein', 'No', 'لا', 'Non'],
    'unknown': ['Unbekannt', 'Unknown', 'غير معروف', 'Inconnu'],
    'routeStart': ['Route starten', 'Start route', 'ابدأ الطريق', 'Démarrer l\'itinéraire'],
    'saveFavorite': ['Als Favorit speichern', 'Save as favorite', 'حفظ في المفضلة', 'Ajouter aux favoris'],
    'removeFavorite': ['Favorit entfernen', 'Remove favorite', 'إزالة من المفضلة', 'Retirer des favoris'],
    'moreInfo': ['Weitere Informationen', 'More information', 'مزيد من المعلومات', 'Plus d\'informations'],
    'call': ['Anrufen', 'Call', 'اتصال', 'Appeler'],
    'website': ['Website', 'Website', 'الموقع', 'Site web'],
    'reportError': ['Fehler melden', 'Report an error', 'أبلغ عن خطأ', 'Signaler une erreur'],
    'reportHint': ['Was ist falsch an diesem Eintrag?', 'What is wrong with this entry?', 'ما الخطأ في هذا الإدخال؟', 'Qu\'est-ce qui est incorrect dans cette fiche ?'],
    'reportSent': ['Danke, die Meldung ist angekommen.', 'Thanks, your report was received.', 'شكراً، تم استلام بلاغك.', 'Merci, votre signalement a été reçu.'],
    'send': ['Senden', 'Send', 'إرسال', 'Envoyer'],
    'cancel': ['Abbrechen', 'Cancel', 'إلغاء', 'Annuler'],
    'openingHours': ['Öffnungszeiten', 'Opening hours', 'أوقات العمل', 'Horaires'],
    'description': ['Beschreibung', 'Description', 'الوصف', 'Description'],
    'contact': ['Kontakt', 'Contact', 'الاتصال', 'Contact'],
    'address': ['Adresse', 'Address', 'العنوان', 'Adresse'],
    'cuisine': ['Küchenrichtung', 'Cuisine', 'نوع المطبخ', 'Type de cuisine'],
    'distance': ['Entfernung', 'Distance', 'المسافة', 'Distance'],
    'favoritesEmpty': ['Noch keine Favoriten', 'No favorites yet', 'لا مفضلات بعد', 'Pas encore de favoris'],
    'favoritesEmptyHint': ['Tippe auf das Herz bei einem Standort.', 'Tap the heart on a place to save it.', 'اضغط على القلب لحفظ مكان.', 'Touchez le cœur d\'un lieu pour l\'enregistrer.'],
    'sortBy': ['Sortieren', 'Sort', 'ترتيب', 'Trier'],
    'sortDistance': ['Entfernung', 'Distance', 'المسافة', 'Distance'],
    'sortName': ['Name', 'Name', 'الاسم', 'Nom'],
    'sortCity': ['Stadt', 'City', 'المدينة', 'Ville'],
    'language': ['Sprache', 'Language', 'اللغة', 'Langue'],
    'languageSystem': ['Systemsprache', 'System language', 'لغة النظام', 'Langue du système'],
    'german': ['Deutsch', 'German', 'الألمانية', 'Allemand'],
    'english': ['Englisch', 'English', 'الإنجليزية', 'Anglais'],
    'arabic': ['Arabisch', 'Arabic', 'العربية', 'Arabe'],
    'theme': ['Darstellung', 'Appearance', 'المظهر', 'Apparence'],
    'themeSystem': ['Systemeinstellung', 'System', 'النظام', 'Système'],
    'light': ['Hell', 'Light', 'فاتح', 'Clair'],
    'dark': ['Dunkel', 'Dark', 'داكن', 'Sombre'],
    'serverUrl': ['Server-Adresse', 'Server address', 'عنوان الخادم', 'Adresse du serveur'],
    'serverUrlHint': ['Leer lassen für Demo-Daten', 'Leave empty to use demo data', 'اتركه فارغًا لبيانات تجريبية', 'Laisser vide pour les données de démonstration'],
    'save': ['Speichern', 'Save', 'حفظ', 'Enregistrer'],
    'saved': ['Gespeichert', 'Saved', 'تم الحفظ', 'Enregistré'],
    'about': ['Über die App', 'About', 'حول التطبيق', 'À propos'],
    'version': ['Version', 'Version', 'الإصدار', 'Version'],
    'privacy': ['Datenschutz', 'Privacy', 'الخصوصية', 'Confidentialité'],
    'imprint': ['Impressum', 'Legal notice', 'بيانات الناشر', 'Mentions légales'],
    'contactUs': ['Kontakt aufnehmen', 'Contact us', 'اتصل بنا', 'Nous contacter'],
    'dataSource': ['Datenquelle', 'Data source', 'مصدر البيانات', 'Source des données'],
    'demoData': ['Demo-Daten', 'Demo data', 'بيانات تجريبية', 'Données de démonstration'],
    'demoBanner': ['Demo-Daten – keine echten Betriebe', 'Demo data – not real businesses', 'بيانات تجريبية – ليست أماكن حقيقية', 'Données de démonstration – pas d\'établissements réels'],
    'offlineCachedBanner': ['Offline – gespeicherte Daten vom {date}', 'Offline – saved data from {date}', 'غير متصل – بيانات محفوظة من {date}', 'Hors ligne – données enregistrées du {date}'],
    'offlineBanner': ['Keine Verbindung zum Server', 'No connection to the server', 'لا اتصال بالخادم', 'Pas de connexion au serveur'],
    'retry': ['Erneut versuchen', 'Retry', 'إعادة المحاولة', 'Réessayer'],
    'citySelect': ['Stadt wählen', 'Choose a city', 'اختر مدينة', 'Choisir une ville'],
    'citySelectHint': ['Ohne Standortfreigabe kannst du eine Stadt wählen.', 'Without location access you can pick a city.', 'بدون الوصول إلى الموقع يمكنك اختيار مدينة.', 'Sans accès à la position, vous pouvez choisir une ville.'],
    'useMyLocation': ['Mein Standort', 'My location', 'موقعي', 'Ma position'],
    'locationDenied': ['Standort nicht verfügbar', 'Location not available', 'الموقع غير متاح', 'Position indisponible'],
    'locationDeniedHint': ['Du kannst die App ohne Standort nutzen und eine Stadt wählen.', 'You can use the app without location and pick a city.', 'يمكنك استخدام التطبيق دون الموقع واختيار مدينة.', 'Vous pouvez utiliser l\'app sans position et choisir une ville.'],
    'nearby': ['In der Nähe', 'Nearby', 'قريب', 'À proximité'],
    'loading': ['Wird geladen …', 'Loading …', 'جار التحميل …', 'Chargement …'],
    'errorLoading': ['Daten konnten nicht geladen werden', 'Could not load data', 'تعذر تحميل البيانات', 'Impossible de charger les données'],
    'mapView': ['Karte', 'Map', 'الخريطة', 'Carte'],
    'listView': ['Liste', 'List', 'القائمة', 'Liste'],
    'demoBadge': ['Demo', 'Demo', 'تجريبي', 'Démo'],
    'today': ['Heute', 'Today', 'اليوم', 'Aujourd\'hui'],
    'social': ['Social Media', 'Social media', 'شبكات التواصل', 'Réseaux sociaux'],
    'priceRange': ['Preisniveau', 'Price range', 'مستوى السعر', 'Gamme de prix'],
    'filterRadius': ['Radius', 'Radius', 'نطاق', 'Rayon'],
    'customRadius': ['Eigener Radius', 'Custom radius', 'نطاق مخصص', 'Rayon personnalisé'],
    'showOnMap': ['Auf Karte zeigen', 'Show on map', 'اعرض على الخريطة', 'Afficher sur la carte'],
    'photoGallery': ['Bilder', 'Photos', 'الصور', 'Photos'],
    'notifications': ['Benachrichtigungen', 'Notifications', 'الإشعارات', 'Notifications'],
    'notificationsWhy': ['Neue geprüfte Halal-Standorte in deiner Nähe. Kein Konto, kein Tracking.', 'New verified halal places nearby. No account, no tracking.', 'أماكن حلال معتمدة جديدة قريبة منك. بدون حساب وبدون تتبع.', 'Nouveaux lieux halal vérifiés près de chez vous. Sans compte, sans suivi.'],
    'notificationsOn': ['Benachrichtigungen aktiv', 'Notifications active', 'الإشعارات مفعّلة', 'Notifications activées'],
    'notificationsOff': ['Benachrichtigungen aus', 'Notifications off', 'الإشعارات متوقفة', 'Notifications désactivées'],
    'notificationsSetup': ['Push ist in dieser App-Version nicht eingerichtet (Firebase-Werte fehlen beim Build).', 'Push is not set up in this build (Firebase values missing).', 'الإشعارات غير مهيأة في هذا الإصدار.', 'Les notifications ne sont pas configurées dans cette version.'],
    'consentTitle': ['Benachrichtigungen einschalten?', 'Turn on notifications?', 'تفعيل الإشعارات؟', 'Activer les notifications ?'],
    'consentText': ['Gespeichert werden nur eine Gerätekennung, deine App-Sprache, der eingestellte Radius, optional die gewählte Stadt und, falls du den Standort freigegeben hast, ein auf etwa 1 km gerundeter Standort, damit nur Hinweise aus deinem Umkreis kommen. Kein Name, keine E-Mail, keine laufende Standortverfolgung. Du kannst das jederzeit wieder abschalten; dann wird die Anmeldung gelöscht.', 'Only a device token, your app language, the chosen radius, optionally the selected city and, if you allowed location access, a location rounded to about 1 km are stored, so you only get notices for your area. No name, no email, no ongoing location tracking. You can turn it off anytime; the registration is then deleted.', 'يُخزَّن فقط معرّف الجهاز ولغة التطبيق والنطاق المختار وربما المدينة، وإذا سمحت بالموقع فموقع تقريبي مقرّب إلى نحو 1 كم حتى تصلك إشعارات منطقتك فقط. بدون اسم أو بريد إلكتروني أو تتبع مستمر للموقع. يمكنك الإيقاف في أي وقت فيُحذف التسجيل.', 'Seuls un identifiant d\'appareil, la langue de l\'app, le rayon choisi, éventuellement la ville et, si vous avez autorisé la localisation, une position arrondie à environ 1 km sont enregistrés, pour ne recevoir que des notifications de votre secteur. Aucun nom, aucun e-mail, aucun suivi continu de la position. Vous pouvez désactiver à tout moment ; l\'inscription est alors supprimée.'],
    'enable': ['Einschalten', 'Turn on', 'تفعيل', 'Activer'],
    'radiusLabel': ['Radius für Meldungen', 'Radius for alerts', 'نطاق التنبيهات', 'Rayon des alertes'],
    'deviceRegistered': ['Gerät ist für Meldungen angemeldet', 'Device is registered for alerts', 'الجهاز مسجل للتنبيهات', 'L\'appareil est enregistré pour les alertes'],
    'deviceRegisterFailed': ['Anmeldung fehlgeschlagen', 'Registration failed', 'فشل التسجيل', 'Échec de l\'enregistrement'],
    'disconnectDevice': ['Gerät abmelden', 'Unregister device', 'إلغاء تسجيل الجهاز', 'Désenregistrer l\'appareil'],
    'notificationCity': ['Stadt für Meldungen', 'City for alerts', 'مدينة التنبيهات', 'Ville des alertes'],
    'legalNote': ['Angaben ohne Gewähr. Geprüfte Einträge werden regelmäßig kontrolliert.', 'Information without guarantee. Verified entries are checked regularly.', 'المعلومات دون ضمان. يتم مراجعة الإدخالات المعتمدة بانتظام.', 'Informations sans garantie. Les fiches vérifiées sont contrôlées régulièrement.'],
    'onboardingSkip': ['Überspringen', 'Skip', 'تخطٍّ', 'Passer'],
    'onboardingNext': ['Weiter', 'Continue', 'التالي', 'Continuer'],
    'onboardingStart': ['Los geht\'s', 'Get started', 'هيا نبدأ', 'C\'est parti'],
    'onboardingWelcomeTitle': ['Willkommen bei HalalMap', 'Welcome to HalalMap', 'مرحباً بك في حلال ماب', 'Bienvenue sur HalalMap'],
    'onboardingWelcomeBody': ['Geprüfte Halal-Restaurants, Imbisse und Läden auf einer Karte. Ohne Konto.', 'Verified halal restaurants, takeaways and shops on a map. No account.', 'مطاعم ومتاجر حلال معتمدة على الخريطة. بدون حساب.', 'Restaurants, snacks et boutiques halal vérifiés sur une carte. Sans compte.'],
    'onboardingWelcomeBullet1': ['Karte mit Filtern nach Kategorie, Stadt und Umkreis', 'Map with filters by category, city and radius', 'خريطة مع فلاتر حسب الفئة والمدينة والنطاق', 'Carte avec filtres par catégorie, ville et rayon'],
    'onboardingWelcomeBullet2': ['Details mit Öffnungszeiten, Zertifikat und Hinweisen', 'Details with opening hours, certificate and notes', 'تفاصيل مع أوقات العمل والشهادة والملاحظات', 'Détails avec horaires, certificat et remarques'],
    'onboardingWelcomeBullet3': ['Favoriten bleiben auf dem Gerät, ohne Anmeldung', 'Favorites stay on the device, no sign-in', 'المفضلة تبقى على الجهاز بدون تسجيل', 'Les favoris restent sur l\'appareil, sans inscription'],
    'onboardingLanguageTitle': ['Sprache wählen', 'Choose your language', 'اختر اللغة', 'Choisissez votre langue'],
    'onboardingLanguageBody': ['Du kannst die Sprache jederzeit in den Einstellungen ändern.', 'You can change the language anytime in settings.', 'يمكنك تغيير اللغة في أي وقت من الإعدادات.', 'Vous pouvez changer de langue à tout moment dans les réglages.'],
    'onboardingThemeTitle': ['Hell oder dunkel?', 'Light or dark?', 'فاتح أم داكن؟', 'Clair ou sombre ?'],
    'onboardingThemeBody': ['Die Wahl lässt sich später ändern.', 'You can change this later.', 'يمكن تغيير ذلك لاحقاً.', 'Modifiable plus tard.'],
    'onboardingPermTitle': ['Standort und Meldungen', 'Location and notifications', 'الموقع والإشعارات', 'Position et notifications'],
    'onboardingLocationBody': ['Für die Karte wird dein Standort nur auf dem Gerät genutzt, um nahe Standorte anzuzeigen. Schaltest du Meldungen ein, werden Koordinaten an den Server übertragen, damit passende neue Standorte gemeldet werden. Werbung nutzt nur deine Stadt, nicht deine Koordinaten. Ohne Freigabe kannst du eine Stadt wählen.', 'For the map your location is used on the device only, to show nearby places. If you turn on notifications, coordinates are sent to the server so matching new places can be reported. Ads use only your city, not your coordinates. Without permission you can pick a city.', 'تُستخدم معلومات موقعك على الجهاز فقط لعرض الأماكن القريبة على الخريطة. إذا فعّلت الإشعارات، تُرسل الإحداثيات إلى الخادم لإبلاغك بالأماكن الجديدة المناسبة. الإعلانات تستخدم مدينتك فقط، لا إحداثياتك. بدون إذن يمكنك اختيار مدينة.', 'Pour la carte, votre position est utilisée uniquement sur l\'appareil afin d\'afficher les lieux proches. Si vous activez les notifications, des coordonnées sont envoyées au serveur pour signaler les nouveaux lieux correspondants. Les publicités utilisent uniquement votre ville, pas vos coordonnées. Sans autorisation, vous pouvez choisir une ville.'],
    'onboardingAllowLocation': ['Standort erlauben', 'Allow location', 'السماح بالموقع', 'Autoriser la position'],
    'onboardingLocationDone': ['Standort aktiv', 'Location active', 'الموقع مفعّل', 'Position activée'],
    'onboardingNotificationsBody': ['Nur neue geprüfte Standorte in deiner Nähe, jederzeit abschaltbar.', 'Only new verified places nearby, can be turned off anytime.', 'فقط أماكن معتمدة جديدة قريبة منك، ويمكن إيقافها في أي وقت.', 'Uniquement les nouveaux lieux vérifiés à proximité, désactivable à tout moment.'],
    'onboardingAllowNotifications': ['Meldungen erlauben', 'Allow notifications', 'السماح بالإشعارات', 'Autoriser les notifications'],
    'onboardingNotNow': ['Später', 'Not now', 'لاحقاً', 'Plus tard'],
    'onboardingAnalyticsTitle': ['Nutzungszahlen ohne Konto', 'Usage counts without an account', 'إحصاءات استخدام بدون حساب', 'Statistiques sans compte'],
    'onboardingAnalyticsBody': ['Optional: Die App zählt mit einer zufälligen App-Kennung, welche Standorte geöffnet und welche Filter genutzt werden, und ob die App an einem Tag geöffnet wurde (höchstens eine Zählung pro Tag). Das ist keine Werbe-ID und wird nicht mit anderen Daten zusammengeführt. Ohne Zustimmung werden keine Zahlen gesendet; Favoriten und Einstellungen bleiben lokal.', 'Optional: with a random app identifier the app counts which places are opened and which filters are used, and whether the app was opened on a day (at most one count per day). This is not an advertising ID and is not merged with other data. Without consent no counts are sent; favorites and settings stay local.', 'اختياري: يحسب التطبيق بمعرّف تطبيق عشوائي الأماكن التي تُفتح والفلاتر المستخدمة، وما إذا كان التطبيق قد فُتح في ذلك اليوم (حساب واحد كحد أقصى في اليوم). هذا ليس معرّفاً إعلانياً ولا يُدمج مع بيانات أخرى. بدون موافقة لا تُرسل أي أرقام.', 'Facultatif : avec un identifiant d\'app aléatoire, l\'app compte les fiches ouvertes et les filtres utilisés, ainsi que si l\'app a été ouverte un jour donné (au plus une fois par jour). Ce n\'est pas un identifiant publicitaire et ce n\'est pas fusionné avec d\'autres données. Sans consentement, aucune donnée n\'est envoyée.'],
    'onboardingAnalyticsOn': ['Anonyme Zahlen senden', 'Send anonymous counts', 'إرسال أرقام مجهولة', 'Envoyer des statistiques anonymes'],
    'onboardingAgain': ['Einführung erneut anzeigen', 'Show introduction again', 'عرض المقدمة مرة أخرى', 'Revoir l\'introduction'],
    'analytics': ['Nutzungszahlen ohne Konto', 'Usage counts without an account', 'إحصاءات استخدام بدون حساب', 'Statistiques sans compte'],
    'cookies': ['Cookies und Speicher', 'Cookies and storage', 'ملفات تعريف الارتباط والتخزين', 'Cookies et stockage'],
    'cookiesText': ['Die App setzt keine Cookies. Favoriten, Sprache und Darstellung liegen lokal auf dem Gerät. Nur wenn du Nutzungszahlen erlaubst, sendet die App Ereignisse mit einer zufälligen App-Kennung, darunter eine Zählung je Tag, an dem du die App öffnest, ohne Konto und ohne Werbe-ID. Für Meldungen werden Koordinaten an den Server übertragen, für Karte und Werbung nicht.', 'The app sets no cookies. Favorites, language and appearance are stored locally. Only if you allow usage counts does the app send events with a random app identifier, including one count per day on which you open the app, without an account and without an advertising ID. For notifications, coordinates are sent to the server; for the map and ads they are not.', 'لا يستخدم التطبيق ملفات تعريف ارتباط. المفضلة واللغة والمظهر تُحفظ محلياً. فقط عند السماح بالإحصاءات يرسل التطبيق أحداثاً بمعرّف تطبيق عشوائي، منها حساب واحد لكل يوم تفتح فيه التطبيق، بدون حساب وبدون معرّف إعلاني. للإشعارات تُرسل الإحداثيات إلى الخادم، وللخريطة والإعلانات لا.', 'L\'app n\'utilise aucun cookie. Les favoris, la langue et l\'apparence sont stockés localement. Ce n\'est que si vous autorisez les statistiques que l\'app envoie des événements avec un identifiant d\'app aléatoire, dont un comptage par jour où vous ouvrez l\'app, sans compte et sans identifiant publicitaire. Pour les notifications, des coordonnées sont envoyées au serveur ; pour la carte et les publicités, non.'],
    'routeTitle': ['Route', 'Route', 'الطريق', 'Itinéraire'],
    'routeInApp': ['Route in der App', 'Route in the app', 'الطريق في التطبيق', 'Itinéraire dans l\'app'],
    'routeDirect': ['Luftlinie', 'Direct line', 'خط مباشر', 'Ligne directe'],
    'routeNoService': ['Kein Routendienst eingerichtet, daher Luftlinie. Der Dienst lässt sich im Admin-Panel eintragen.', 'No routing service configured, showing the direct line. A service can be set in the admin panel.', 'لا توجد خدمة مسارات مهيأة، يتم عرض الخط المباشر. يمكن ضبط الخدمة في لوحة الإدارة.', 'Aucun service d\'itinéraire configuré, ligne directe affichée. Un service peut être défini dans l\'admin.'],
    'routeOpenExternal': ['In Karten-App öffnen', 'Open in maps app', 'افتح في تطبيق الخرائط', 'Ouvrir dans l\'app de cartes'],
    'routeDistance': ['Strecke', 'Distance', 'المسافة', 'Distance'],
    'routeDuration': ['Fahrzeit', 'Drive time', 'مدة القيادة', 'Durée'],
    'routeLoading': ['Route wird geladen …', 'Loading route …', 'جار تحميل الطريق …', 'Chargement de l\'itinéraire …'],
    'routeFailed': ['Route konnte nicht geladen werden', 'Could not load the route', 'تعذر تحميل الطريق', 'Impossible de charger l\'itinéraire'],
    'french': ['Französisch', 'French', 'الفرنسية', 'Français'],
    'adLabel': ['Anzeige', 'Ad', 'إعلان', 'Publicité'],
    'close': ['Schließen', 'Close', 'إغلاق', 'Fermer'],
    'learnMore': ['Mehr erfahren', 'Learn more', 'المزيد', 'En savoir plus'],
    'adPopupOptOut': ['Keine Werbe-Popups mehr', 'No more ad popups', 'لا مزيد من النوافذ الإعلانية', 'Plus de fenêtres publicitaires'],
    'adPopupAllow': ['Werbe-Popups erlauben', 'Allow ad popups', 'السماح بالنوافذ الإعلانية', 'Autoriser les fenêtres publicitaires'],
    'adPopupSettings': ['Werbe-Popups', 'Ad popups', 'النوافذ الإعلانية', 'Fenêtres publicitaires'],
    'source': ['Quelle', 'Source', 'المصدر', 'Source'],
    'sourceNote': ['Woher die Angaben stammen', 'Where the details come from', 'مصدر المعلومات', 'Provenance des informations'],
    'photos': ['Fotos', 'Photos', 'الصور', 'Photos'],
    'certCheckedBy': ['Zertifikat geprüft von', 'Certificate checked by', 'تم التحقق من الشهادة بواسطة', 'Certificat vérifié par'],
    'reportTitle': ['Meldung an HalalMap', 'Report to HalalMap', 'بلاغ إلى حلال ماب', 'Signaler à HalalMap'],
    'reportChooseKind': ['Was möchtest du melden?', 'What would you like to report?', 'ما الذي تريد الإبلاغ عنه؟', 'Que voulez-vous signaler ?'],
    'reportKindClosed': ['Geschäft geschlossen', 'Place closed', 'المتجر مغلق', 'Établissement fermé'],
    'reportKindChange': ['Angaben stimmen nicht', 'Details are wrong', 'المعلومات غير صحيحة', 'Informations incorrectes'],
    'reportKindNew': ['Neu eröffnet', 'Newly opened', 'افتُتح حديثًا', 'Nouvellement ouvert'],
    'reportKindAdd': ['Geschäft fehlt', 'Place is missing', 'المتجر غير موجود', 'Établissement manquant'],
    'reportHint2': ['Kurz beschreiben, was nicht stimmt. Name und Stadt reichen bei neuen Geschäften.', 'Briefly describe what is wrong. Name and city are enough for new places.', 'صف بإيجاز ما هو غير صحيح. يكفي الاسم والمدينة للأماكن الجديدة.', 'Décrivez brièvement le problème. Nom et ville suffisent pour un nouvel établissement.'],
    'reportName': ['Name des Geschäfts', 'Place name', 'اسم المتجر', 'Nom de l\'établissement'],
    'reportCity': ['Stadt', 'City', 'المدينة', 'Ville'],
    'reportAddress': ['Straße (optional)', 'Street (optional)', 'الشارع (اختياري)', 'Rue (facultatif)'],
    'reportMessage': ['Was ist zu melden?', 'What should we know?', 'ما الذي تريد إبلاغنا به؟', 'Que devons-nous savoir ?'],
    'reportContact': ['Kontakt (optional)', 'Contact (optional)', 'للتواصل (اختياري)', 'Contact (facultatif)'],
    'reportSend': ['Meldung senden', 'Send report', 'إرسال البلاغ', 'Envoyer le signalement'],
    'reportThanks': ['Danke, die Meldung ist angekommen. Wir prüfen sie.', 'Thanks, your report arrived. We will check it.', 'شكرًا، وصل البلاغ وسنراجعه.', 'Merci, votre signalement est arrivé. Nous le vérifions.'],
    'reportNeedsText': ['Bitte kurz beschreiben (mindestens 5 Zeichen).', 'Please describe it briefly (at least 5 characters).', 'يرجى الوصف بإيجاز (5 أحرف على الأقل).', 'Merci de décrire brièvement (5 caractères minimum).'],
    'reportNeedsName': ['Bitte den Namen des Geschäfts angeben.', 'Please enter the place name.', 'يرجى إدخال اسم المتجر.', 'Merci d\'indiquer le nom.'],
    'reportMissingPlace': ['Geschäft fehlt oder ist falsch?', 'Place missing or wrong?', 'متجر مفقود أو معلومات خاطئة؟', 'Établissement manquant ou erroné ?'],
  };

  static const List<String> weekdaysDe = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  static const List<String> weekdaysEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  static const List<String> weekdaysFr = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  static const List<String> weekdaysAr = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];

  String t(String key) {
    final entry = _strings[key];
    if (entry == null) return key;
    switch (lang) {
      case 'en':
        return entry[1];
      case 'ar':
        return entry[2];
      case 'fr':
        return entry.length > 3 ? entry[3] : entry[1];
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
      case 'fr':
        return weekdaysFr[i];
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

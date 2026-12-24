import 'dart:convert';

class Category {
  final String key;
  final String nameDe;
  final String nameEn;
  final String nameAr;
  final String color;

  const Category({required this.key, required this.nameDe, required this.nameEn, required this.nameAr, required this.color});

  factory Category.fromJson(Map<String, dynamic> j) => Category(
        key: j['key'] as String,
        nameDe: j['name_de'] as String? ?? j['key'] as String,
        nameEn: j['name_en'] as String? ?? j['key'] as String,
        nameAr: j['name_ar'] as String? ?? j['key'] as String,
        color: j['color'] as String? ?? '#0E7C5A',
      );

  String name(String lang) => lang == 'en' ? nameEn : (lang == 'ar' ? nameAr : nameDe);
}

class CityInfo {
  final String name;
  final String country;
  final double lat;
  final double lng;
  final int locationCount;

  const CityInfo({required this.name, required this.country, required this.lat, required this.lng, this.locationCount = 0});

  factory CityInfo.fromJson(Map<String, dynamic> j) => CityInfo(
        name: j['name'] as String,
        country: (j['country'] as String?) ?? 'DE',
        lat: (j['lat'] as num).toDouble(),
        lng: (j['lng'] as num).toDouble(),
        locationCount: (j['locationCount'] as num?)?.toInt() ?? 0,
      );
}

class OpeningRange {
  final int open;
  final int close;
  const OpeningRange(this.open, this.close);

  String get openLabel => formatMinutes(open);
  String get closeLabel => formatMinutes(close % 1440);

  static String formatMinutes(int minutes) {
    final m = ((minutes % 1440) + 1440) % 1440;
    final h = (m ~/ 60).toString().padLeft(2, '0');
    final mm = (m % 60).toString().padLeft(2, '0');
    return '$h:$mm';
  }
}

class HalalCertificate {
  final String? name;
  final String? issuer;
  final String? validUntil;
  final String? checkedBy;
  final String? checkedAt;
  const HalalCertificate({this.name, this.issuer, this.validUntil, this.checkedBy, this.checkedAt});

  factory HalalCertificate.fromJson(Map<String, dynamic> j) => HalalCertificate(
        name: j['name'] as String?,
        issuer: j['issuer'] as String?,
        validUntil: j['validUntil'] as String?,
        checkedBy: j['checkedBy'] as String?,
        checkedAt: j['checkedAt'] as String?,
      );

  bool get isEmpty => (name == null || name!.isEmpty) && (issuer == null || issuer!.isEmpty) && validUntil == null;
}

/// Herkunft der Angaben: OpenStreetMap, Website, Telefonat, Besuch.
class LocationSource {
  final String label;
  final String? url;
  const LocationSource({required this.label, this.url});

  factory LocationSource.fromJson(Map<String, dynamic> j) =>
      LocationSource(label: (j['label'] as String?) ?? '', url: j['url'] as String?);
}

class HalalInfo {
  final String status;
  final String? lastCheck;
  final HalalCertificate? certificate;
  final bool? servesAlcohol;
  final bool? servesPork;

  /// Schlachtart bei Fleisch: unstunned (ohne Betäubung), stunned (mit Betäubung),
  /// mixed (beides im Angebot), no_meat (kein Fleisch); null = unbekannt.
  final String? slaughterMethod;

  static const List<String> slaughterMethods = ['unstunned', 'stunned', 'mixed', 'no_meat'];

  const HalalInfo({required this.status, this.lastCheck, this.certificate, this.servesAlcohol, this.servesPork, this.slaughterMethod});

  factory HalalInfo.fromJson(Map<String, dynamic> j) => HalalInfo(
        status: j['status'] as String? ?? 'pending',
        lastCheck: j['lastCheck'] as String?,
        certificate: j['certificate'] is Map<String, dynamic> ? HalalCertificate.fromJson(j['certificate'] as Map<String, dynamic>) : null,
        servesAlcohol: j['servesAlcohol'] as bool?,
        servesPork: j['servesPork'] as bool?,
        slaughterMethod: slaughterMethods.contains(j['slaughterMethod']) ? j['slaughterMethod'] as String : null,
      );

  /// Ausstellende Stelle eines öffentlichen Zertifikats, sonst null.
  String? get issuer {
    final value = certificate?.issuer?.trim();
    return value == null || value.isEmpty ? null : value;
  }
}

class AppLocation {
  final int id;
  final String name;
  final String category;
  final Map<String, String> categoryNames;
  final String categoryColor;
  final String? cuisine;
  final String? description;
  final String? street;
  final String? postalCode;
  final String city;
  final String country;
  final double lat;
  final double lng;
  final String? phone;
  final String? website;
  final String? instagram;
  final String? facebook;
  final String? tiktok;
  final String? logoUrl;
  final List<String> images;
  final Map<int, List<OpeningRange>> openingHours;
  final bool hasOpeningHours;
  final bool? openNow;
  final HalalInfo halal;
  final String? priceRange;
  final double? distanceKm;
  final bool isDemo;
  final LocationSource? source;

  const AppLocation({
    required this.id,
    required this.name,
    required this.category,
    required this.categoryNames,
    required this.categoryColor,
    this.cuisine,
    this.description,
    this.street,
    this.postalCode,
    required this.city,
    required this.country,
    required this.lat,
    required this.lng,
    this.phone,
    this.website,
    this.instagram,
    this.facebook,
    this.tiktok,
    this.logoUrl,
    required this.images,
    required this.openingHours,
    required this.hasOpeningHours,
    this.openNow,
    required this.halal,
    this.priceRange,
    this.distanceKm,
    required this.isDemo,
    this.source,
  });

  String categoryName(String lang) => categoryNames[lang] ?? categoryNames['de'] ?? category;

  String? get addressLine {
    final parts = <String>[
      if (street != null && street!.isNotEmpty) street!,
      if (postalCode != null && postalCode!.isNotEmpty) postalCode!,
      city,
    ];
    return parts.isEmpty ? null : parts.join(', ');
  }

  String? get imageUrl => images.isNotEmpty ? images.first : logoUrl;

  factory AppLocation.fromJson(Map<String, dynamic> j) {
    final address = (j['address'] as Map<String, dynamic>?) ?? const {};
    final hours = <int, List<OpeningRange>>{};
    final rawHours = j['openingHours'] as Map<String, dynamic>?;
    if (rawHours != null) {
      rawHours.forEach((key, value) {
        final day = int.tryParse(key);
        if (day == null || value is! List) return;
        hours[day] = value
            .whereType<Map<String, dynamic>>()
            .map((r) => OpeningRange((r['open'] as num).toInt(), (r['close'] as num).toInt()))
            .toList();
      });
    }
    final social = (j['social'] as Map<String, dynamic>?) ?? const {};
    final categoryNamesRaw = (j['categoryName'] as Map<String, dynamic>?) ?? const {};
    return AppLocation(
      id: (j['id'] as num).toInt(),
      name: j['name'] as String,
      category: j['category'] as String? ?? 'restaurant',
      categoryNames: {
        'de': categoryNamesRaw['de'] as String? ?? '',
        'en': categoryNamesRaw['en'] as String? ?? '',
        'ar': categoryNamesRaw['ar'] as String? ?? '',
      },
      categoryColor: j['categoryColor'] as String? ?? '#0E7C5A',
      cuisine: j['cuisine'] as String?,
      description: j['description'] as String?,
      street: address['street'] as String?,
      postalCode: address['postalCode'] as String?,
      city: address['city'] as String? ?? '',
      country: address['country'] as String? ?? 'DE',
      lat: (j['lat'] as num).toDouble(),
      lng: (j['lng'] as num).toDouble(),
      phone: j['phone'] as String?,
      website: j['website'] as String?,
      instagram: social['instagram'] as String?,
      facebook: social['facebook'] as String?,
      tiktok: social['tiktok'] as String?,
      logoUrl: j['logoUrl'] as String?,
      images: ((j['images'] as List?) ?? const []).whereType<String>().toList(),
      openingHours: hours,
      hasOpeningHours: j['hasOpeningHours'] as bool? ?? hours.isNotEmpty,
      openNow: j['openNow'] as bool?,
      halal: HalalInfo.fromJson((j['halal'] as Map<String, dynamic>?) ?? const {}),
      priceRange: j['priceRange'] as String?,
      distanceKm: (j['distanceKm'] as num?)?.toDouble(),
      isDemo: j['isDemo'] as bool? ?? false,
      source: j['source'] is Map<String, dynamic> ? LocationSource.fromJson(j['source'] as Map<String, dynamic>) : null,
    );
  }

  AppLocation copyWith({double? distanceKm, bool? openNow}) => AppLocation(
        id: id, name: name, category: category, categoryNames: categoryNames, categoryColor: categoryColor,
        cuisine: cuisine, description: description, street: street, postalCode: postalCode, city: city,
        country: country, lat: lat, lng: lng, phone: phone, website: website, instagram: instagram,
        facebook: facebook, tiktok: tiktok, logoUrl: logoUrl, images: images, openingHours: openingHours,
        hasOpeningHours: hasOpeningHours, openNow: openNow ?? this.openNow, halal: halal,
        priceRange: priceRange, distanceKm: distanceKm ?? this.distanceKm, isDemo: isDemo, source: source,
      );

  Map<String, dynamic> toJson() => {
        'id': id, 'name': name, 'category': category, 'categoryColor': categoryColor,
        'categoryName': categoryNames, 'city': city, 'lat': lat, 'lng': lng,
      };

  static List<AppLocation> listFromJson(dynamic decoded) {
    final list = decoded is Map<String, dynamic> ? (decoded['locations'] as List?) : decoded as List?;
    return (list ?? const []).whereType<Map<String, dynamic>>().map(AppLocation.fromJson).toList();
  }

  static List<AppLocation> fromRaw(String jsonString) => listFromJson(jsonDecode(jsonString));
}

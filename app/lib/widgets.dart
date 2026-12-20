import 'package:cached_network_image/cached_network_image.dart';
import 'dart:math' as math;
import 'package:flutter/material.dart';

import 'l10n.dart';
import 'models.dart';
import 'state.dart';
import 'theme.dart';
import 'util.dart';

IconData categoryIcon(String key) {
  switch (key) {
    case 'restaurant':
      return Icons.restaurant;
    case 'imbiss':
      return Icons.lunch_dining;
    case 'metzgerei':
      return Icons.kebab_dining;
    case 'baeckerei':
      return Icons.bakery_dining;
    case 'lebensmittel':
      return Icons.local_grocery_store;
    default:
      return Icons.storefront;
  }
}

class PlaceImage extends StatelessWidget {
  final AppLocation location;
  final double size;
  final double radius;
  final bool showIcon;
  final String serverUrl;

  const PlaceImage({super.key, required this.location, this.size = 88, this.radius = 16, this.showIcon = true, this.serverUrl = ''});

  @override
  Widget build(BuildContext context) {
    final color = colorFromHex(location.categoryColor);
    final fallback = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [color.withValues(alpha: 0.92), Color.lerp(color, Colors.black, 0.28)!],
        ),
      ),
      child: showIcon
          ? Center(child: Icon(categoryIcon(location.category), color: Colors.white, size: size * 0.36))
          : null,
    );
    final url = location.imageUrl;
    if (url == null || url.isEmpty) return fallback;
    var resolved = '';
    if (url.startsWith('http')) {
      resolved = url;
    } else if (url.startsWith('/') && serverUrl.isNotEmpty) {
      var base = serverUrl.trim();
      if (base.endsWith('/')) base = base.substring(0, base.length - 1);
      resolved = '$base$url';
    }
    if (resolved.isEmpty) return fallback;
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: Image(
        image: CachedNetworkImageProvider(resolved),
        width: size,
        height: size,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => fallback,
      ),
    );
  }
}

class HalalBadge extends StatelessWidget {
  final String status;
  final L l;
  const HalalBadge({super.key, required this.status, required this.l});

  @override
  Widget build(BuildContext context) {
    final (label, icon, bg, fg) = switch (status) {
      'verified' => (l.t('halalVerified'), Icons.verified, const Color(0xFFE4F5EC), brandGreenDark),
      'recheck' => (l.t('halalRecheck'), Icons.error_outline, const Color(0xFFFDECEC), const Color(0xFFB42318)),
      'disabled' => (l.t('halalDisabled'), Icons.block, const Color(0xFFEDEFEE), const Color(0xFF5C6B64)),
      _ => (l.t('halalPending'), Icons.hourglass_bottom, const Color(0xFFFDF3D8), const Color(0xFF8A5A00)),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 14, color: fg),
        const SizedBox(width: 5),
        Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg)),
      ]),
    );
  }
}

class OpenBadge extends StatelessWidget {
  final bool? openNow;
  final bool hasHours;
  final L l;
  const OpenBadge({super.key, required this.openNow, required this.hasHours, required this.l});

  @override
  Widget build(BuildContext context) {
    if (!hasHours || openNow == null) {
      return Text(l.t('hoursUnknown'), style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant));
    }
    final open = openNow!;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 7, height: 7, decoration: BoxDecoration(color: open ? brandGreen : const Color(0xFFB42318), shape: BoxShape.circle)),
      const SizedBox(width: 6),
      Text(open ? l.t('openNow') : l.t('closed'),
          style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: open ? brandGreenDark : const Color(0xFFB42318))),
    ]);
  }
}

class LocationCard extends StatelessWidget {
  final AppLocation location;
  final AppState state;
  final VoidCallback onTap;
  final VoidCallback? onFavorite;

  const LocationCard({super.key, required this.location, required this.state, required this.onTap, this.onFavorite});

  @override
  Widget build(BuildContext context) {
    final l = state.l;
    final theme = Theme.of(context);
    final isFav = state.isFavorite(location.id);
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            PlaceImage(location: location, size: 84, radius: 14, serverUrl: state.serverUrl),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(
                    child: Text(location.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                  ),
                  if (onFavorite != null)
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      icon: Icon(isFav ? Icons.favorite : Icons.favorite_border,
                          color: isFav ? const Color(0xFFE03B3B) : theme.colorScheme.onSurfaceVariant),
                      onPressed: onFavorite,
                      tooltip: isFav ? l.t('removeFavorite') : l.t('saveFavorite'),
                    ),
                ]),
                const SizedBox(height: 2),
                Text(
                  [location.categoryName(state.languageCode), if (location.cuisine != null && location.cuisine!.isNotEmpty) location.cuisine!].join(' · '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                ),
                const SizedBox(height: 6),
                Row(children: [
                  Icon(Icons.place_outlined, size: 14, color: theme.colorScheme.onSurfaceVariant),
                  const SizedBox(width: 3),
                  Expanded(
                    child: Text('${location.city}${location.distanceKm != null ? ' · ${formatDistance(location.distanceKm, l.t('km'))}' : ''}',
                        maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                  ),
                ]),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  HalalBadge(status: location.halal.status, l: l),
                  OpenBadge(openNow: location.openNow, hasHours: location.hasOpeningHours, l: l),
                  if (location.isDemo)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(color: const Color(0xFFE8EDFF), borderRadius: BorderRadius.circular(999)),
                      child: Text(l.t('demoBadge'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8))),
                    ),
                ]),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? action;
  const EmptyState({super.key, required this.icon, required this.title, this.subtitle, this.action});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: 72, height: 72,
            decoration: BoxDecoration(color: theme.colorScheme.primaryContainer, shape: BoxShape.circle),
            child: Icon(icon, size: 34, color: theme.colorScheme.onPrimaryContainer),
          ),
          const SizedBox(height: 16),
          Text(title, textAlign: TextAlign.center, style: theme.textTheme.titleMedium),
          if (subtitle != null) ...[
            const SizedBox(height: 6),
            Text(subtitle!, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          ],
          if (action != null) ...[const SizedBox(height: 18), action!],
        ]),
      ),
    );
  }
}

class StatusBanner extends StatelessWidget {
  final String text;
  final Color color;
  final IconData icon;
  final Widget? trailing;
  const StatusBanner({super.key, required this.text, required this.color, required this.icon, this.trailing});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(12)),
      child: Row(children: [
        Icon(icon, size: 16, color: color),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: TextStyle(fontSize: 12.5, color: color, fontWeight: FontWeight.w600))),
        if (trailing != null) trailing!,
      ]),
    );
  }
}

/// Kompass über der Karte: zeigt die tatsächliche Kartendrehung.
/// Die Nadel dreht gegenläufig zur Karte, damit sie immer nach Norden zeigt.
/// Ein Tippen setzt die Karte zurück nach Norden.
class MapCompass extends StatelessWidget {
  final double rotation;
  final VoidCallback onTap;
  final String northLabel;
  const MapCompass({super.key, required this.rotation, required this.onTap, this.northLabel = 'N'});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final active = rotation.abs() > 0.5;
    return Material(
      color: theme.colorScheme.surface,
      borderRadius: BorderRadius.circular(16),
      elevation: 3,
      shadowColor: Colors.black.withValues(alpha: 0.2),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: SizedBox(
          width: 50,
          height: 50,
          child: Center(
            child: Transform.rotate(
              angle: -rotation * math.pi / 180,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.navigation_rounded, size: 19, color: active ? theme.colorScheme.primary : theme.colorScheme.onSurfaceVariant),
                  Text(
                    northLabel,
                    style: TextStyle(
                      fontSize: 9,
                      height: 1.1,
                      fontWeight: FontWeight.w700,
                      color: active ? theme.colorScheme.primary : theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

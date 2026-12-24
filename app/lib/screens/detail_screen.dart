import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../models.dart';
import '../report.dart';
import '../state.dart';
import '../theme.dart';
import '../util.dart';
import '../widgets.dart';
import 'route_screen.dart';

class DetailScreen extends StatefulWidget {
  final int locationId;
  final AppLocation? initial;
  const DetailScreen({super.key, required this.locationId, this.initial});

  @override
  State<DetailScreen> createState() => _DetailScreenState();
}

class _DetailScreenState extends State<DetailScreen> {
  AppLocation? _location;
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _location = widget.initial;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      AppStateScope.of(context).track('detail_view', locationId: widget.locationId);
      _refresh();
    });
  }

  Future<void> _refresh() async {
    final state = AppStateScope.of(context);
    setState(() => _loading = true);
    final fresh = await state.refreshLocation(widget.locationId);
    if (!mounted) return;
    setState(() {
      _loading = false;
      if (fresh != null) {
        _location = fresh;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = AppStateScope.of(context);
    final l = state.l;
    final theme = Theme.of(context);
    final loc = _location;

    if (loc == null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(child: _loading ? const CircularProgressIndicator() : Text(l.t('errorLoading'))),
      );
    }

    final isFav = state.isFavorite(loc.id);
    final color = colorFromHex(loc.categoryColor);
    final now = DateTime.now();
    final today = currentWeekday(now);

    return Scaffold(
      body: CustomScrollView(slivers: [
        SliverAppBar(
          pinned: true,
          expandedHeight: 240,
          backgroundColor: color,
          foregroundColor: Colors.white,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: () => Navigator.of(context).pop(),
          ),
          actions: [
            IconButton(
              icon: Icon(isFav ? Icons.favorite : Icons.favorite_border),
              tooltip: isFav ? l.t('removeFavorite') : l.t('saveFavorite'),
              onPressed: () async {
                await state.toggleFavorite(loc);
                if (mounted) setState(() {});
              },
            ),
          ],
          flexibleSpace: FlexibleSpaceBar(
            background: Stack(fit: StackFit.expand, children: [
              Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [color, Color.lerp(color, Colors.black, 0.45)!],
                  ),
                ),
              ),
              Center(child: Icon(categoryIcon(loc.category), size: 88, color: Colors.white.withValues(alpha: 0.22))),
              Positioned(
                left: 20,
                right: 20,
                bottom: 18,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(loc.name,
                      style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: -0.4)),
                  const SizedBox(height: 6),
                  Text(
                    [loc.categoryName(state.languageCode), if (loc.cuisine != null && loc.cuisine!.isNotEmpty) loc.cuisine!].join(' · '),
                    style: TextStyle(color: Colors.white.withValues(alpha: 0.9), fontSize: 14),
                  ),
                ]),
              ),
            ]),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (_loading) const Padding(padding: EdgeInsets.only(bottom: 8), child: LinearProgressIndicator(minHeight: 2)),
              Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                HalalBadge(status: loc.halal.status, l: l),
                OpenBadge(openNow: loc.openNow, hasHours: loc.hasOpeningHours, l: l),
                if (loc.distanceKm != null) _InfoPill(icon: Icons.near_me_outlined, text: formatDistance(loc.distanceKm, l.t('km'))),
                if (loc.priceRange != null && loc.priceRange!.isNotEmpty) _InfoPill(icon: Icons.payments_outlined, text: loc.priceRange!),
                if (loc.isDemo) _InfoPill(icon: Icons.science_outlined, text: l.t('demoBadge')),
              ]),
              const SizedBox(height: 16),
              _ActionRow(
                onRoute: () {
                  state.track('route_click', locationId: loc.id);
                  Navigator.of(context).push(MaterialPageRoute(
                    builder: (_) => RouteScreen(state: state, location: loc),
                  ));
                },
                onFavorite: () async {
                  await state.toggleFavorite(loc);
                  if (mounted) setState(() {});
                },
                isFavorite: isFav,
                onCall: loc.phone != null && loc.phone!.isNotEmpty
                    ? () {
                        state.track('phone_click', locationId: loc.id);
                        openPhone(loc.phone!);
                      }
                    : null,
                onWebsite: loc.website != null && loc.website!.isNotEmpty
                    ? () {
                        state.track('website_click', locationId: loc.id);
                        openWebsite(loc.website!);
                      }
                    : null,
                l: l,
              ),
              if (loc.images.isNotEmpty) ...[
                const SizedBox(height: 18),
                _Section(
                  title: l.t('photos'),
                  child: SizedBox(
                    height: 96,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: loc.images.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 8),
                      itemBuilder: (ctx, i) => ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: Image(
                          image: CachedNetworkImageProvider(_resolveImage(state.serverUrl, loc.images[i])),
                          width: 132,
                          height: 96,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(
                            width: 132,
                            height: 96,
                            color: theme.colorScheme.surfaceContainerHighest,
                            child: Icon(Icons.broken_image_outlined, color: theme.colorScheme.onSurfaceVariant),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 20),
              _Section(
                title: l.t('address'),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(loc.addressLine ?? loc.city),
                  const SizedBox(height: 4),
                  Text('${loc.city}, ${loc.country}', style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                  if (loc.source != null && loc.source!.label.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Row(children: [
                      Icon(Icons.verified_user_outlined, size: 15, color: theme.colorScheme.onSurfaceVariant),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          '${l.t('source')}: ${loc.source!.label}',
                          style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                        ),
                      ),
                    ]),
                  ],
                ]),
              ),
              if (loc.hasOpeningHours) ...[
                const SizedBox(height: 18),
                _Section(
                  title: l.t('openingHours'),
                  child: Column(children: [
                    for (final day in [1, 2, 3, 4, 5, 6, 7])
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 5),
                        child: Row(children: [
                          SizedBox(
                            width: 120,
                            child: Text(
                              l.weekday(day),
                              style: TextStyle(
                                fontWeight: day == today ? FontWeight.w700 : FontWeight.w400,
                                color: day == today ? theme.colorScheme.primary : theme.colorScheme.onSurface,
                              ),
                            ),
                          ),
                          Expanded(
                            child: Text(
                              _dayLabel(loc, day),
                              style: TextStyle(
                                fontWeight: day == today ? FontWeight.w700 : FontWeight.w400,
                                color: day == today ? theme.colorScheme.primary : theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                        ]),
                      ),
                  ]),
                ),
              ],
              if (loc.description != null && loc.description!.isNotEmpty) ...[
                const SizedBox(height: 18),
                _Section(title: l.t('description'), child: Text(loc.description!, style: const TextStyle(height: 1.5))),
              ],
              const SizedBox(height: 18),
              _Section(
                title: l.t('halalVerified'),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  if (loc.halal.lastCheck != null)
                    _DetailRow(label: l.t('lastChecked'), value: formatDate(loc.halal.lastCheck, state.languageCode)),
                  if (loc.halal.certificate != null && !loc.halal.certificate!.isEmpty) ...[
                    if (loc.halal.certificate!.name != null && loc.halal.certificate!.name!.isNotEmpty)
                      _DetailRow(label: l.t('certificate'), value: loc.halal.certificate!.name!),
                    if (loc.halal.certificate!.issuer != null && loc.halal.certificate!.issuer!.isNotEmpty)
                      _DetailRow(label: l.t('certIssuer'), value: loc.halal.certificate!.issuer!),
                    if (loc.halal.certificate!.validUntil != null && loc.halal.certificate!.validUntil!.isNotEmpty)
                      _DetailRow(label: l.t('certValidUntil'), value: formatDate(loc.halal.certificate!.validUntil, state.languageCode)),
                    if (loc.halal.certificate!.checkedBy != null && loc.halal.certificate!.checkedBy!.isNotEmpty)
                      _DetailRow(label: l.t('certCheckedBy'), value: loc.halal.certificate!.checkedBy!),
                  ],
                  _DetailRow(
                    label: l.t('alcohol'),
                    value: loc.halal.servesAlcohol == null ? l.t('unknown') : (loc.halal.servesAlcohol! ? l.t('yes') : l.t('no')),
                    highlight: loc.halal.servesAlcohol == false,
                  ),
                  _DetailRow(
                    label: l.t('pork'),
                    value: loc.halal.servesPork == null ? l.t('unknown') : (loc.halal.servesPork! ? l.t('yes') : l.t('no')),
                    highlight: loc.halal.servesPork == false,
                  ),
                  _DetailRow(
                    label: l.t('slaughter'),
                    value: loc.halal.slaughterMethod == null ? l.t('unknown') : l.t('slaughter_${loc.halal.slaughterMethod}'),
                  ),
                ]),
              ),
              if (_hasContact(loc)) ...[
                const SizedBox(height: 18),
                _Section(
                  title: l.t('contact'),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    if (loc.phone != null && loc.phone!.isNotEmpty)
                      _LinkRow(icon: Icons.phone_outlined, label: loc.phone!, onTap: () => openPhone(loc.phone!)),
                    if (loc.website != null && loc.website!.isNotEmpty)
                      _LinkRow(icon: Icons.language, label: loc.website!, onTap: () => openWebsite(loc.website!)),
                    if (loc.instagram != null && loc.instagram!.isNotEmpty)
                      _LinkRow(icon: Icons.camera_alt_outlined, label: 'Instagram', onTap: () => openSocial(loc.instagram!)),
                    if (loc.facebook != null && loc.facebook!.isNotEmpty)
                      _LinkRow(icon: Icons.facebook, label: 'Facebook', onTap: () => openSocial(loc.facebook!)),
                    if (loc.tiktok != null && loc.tiktok!.isNotEmpty)
                      _LinkRow(icon: Icons.music_note_outlined, label: 'TikTok', onTap: () => openSocial(loc.tiktok!)),
                  ]),
                ),
              ],
              const SizedBox(height: 22),
              OutlinedButton.icon(
                onPressed: () => showReportSheet(context, state, location: loc),
                icon: const Icon(Icons.flag_outlined, size: 18),
                label: Text(l.t('reportError')),
              ),
              const SizedBox(height: 14),
              Text(l.t('legalNote'), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            ]),
          ),
        ),
      ]),
    );
  }

  bool _hasContact(AppLocation loc) =>
      [loc.phone, loc.website, loc.instagram, loc.facebook, loc.tiktok].any((v) => v != null && v.isNotEmpty);

  String _dayLabel(AppLocation loc, int day) {
    final ranges = loc.openingHours[day % 7] ?? const <OpeningRange>[];
    if (ranges.isEmpty) return state.l.t('closedToday');
    return ranges.map((r) => '${r.openLabel} – ${r.closeLabel}${r.close > 1440 ? ' (+1)' : ''}').join(', ');
  }

  /// Bild-URL: relative Pfade kommen vom eigenen Server.
  static String _resolveImage(String serverUrl, String url) {
    if (url.startsWith('http')) return url;
    if (url.startsWith('/') && serverUrl.trim().isNotEmpty) {
      var base = serverUrl.trim();
      if (base.endsWith('/')) base = base.substring(0, base.length - 1);
      return '$base$url';
    }
    return url;
  }
}

extension on _DetailScreenState {
  AppState get state => AppStateScope.of(context);
}

class _Section extends StatelessWidget {
  final String title;
  final Widget child;
  const _Section({required this.title, required this.child});

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: Theme.of(context).textTheme.titleMedium),
      const SizedBox(height: 8),
      Card(
        child: Padding(padding: const EdgeInsets.all(14), child: SizedBox(width: double.infinity, child: child)),
      ),
    ]);
  }
}

class _ActionRow extends StatelessWidget {
  final VoidCallback onRoute;
  final VoidCallback onFavorite;
  final VoidCallback? onCall;
  final VoidCallback? onWebsite;
  final bool isFavorite;
  final dynamic l;
  const _ActionRow({required this.onRoute, required this.onFavorite, required this.onCall, required this.onWebsite, required this.isFavorite, required this.l});

  @override
  Widget build(BuildContext context) {
    return Row(children: [
      Expanded(
        child: FilledButton.icon(
          onPressed: onRoute,
          icon: const Icon(Icons.directions, size: 18),
          label: Text(l.t('routeStart')),
        ),
      ),
      const SizedBox(width: 8),
      _SquareAction(icon: isFavorite ? Icons.favorite : Icons.favorite_border, onTap: onFavorite, active: isFavorite),
      if (onCall != null) ...[const SizedBox(width: 8), _SquareAction(icon: Icons.phone_outlined, onTap: onCall!)],
      if (onWebsite != null) ...[const SizedBox(width: 8), _SquareAction(icon: Icons.language, onTap: onWebsite!)],
    ]);
  }
}

class _SquareAction extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final bool active;
  const _SquareAction({required this.icon, required this.onTap, this.active = false});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surface,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: SizedBox(
          width: 50, height: 50,
          child: Icon(icon, color: active ? const Color(0xFFE03B3B) : theme.colorScheme.onSurface),
        ),
      ),
    );
  }
}

class _InfoPill extends StatelessWidget {
  final IconData icon;
  final String text;
  const _InfoPill({required this.icon, required this.text});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(color: theme.colorScheme.surface, borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 14, color: theme.colorScheme.onSurfaceVariant),
        const SizedBox(width: 5),
        Text(text, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
      ]),
    );
  }
}

class _DetailRow extends StatelessWidget {
  final String label;
  final String value;
  final bool highlight;
  const _DetailRow({required this.label, required this.value, this.highlight = false});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(children: [
        Expanded(child: Text(label, style: TextStyle(color: theme.colorScheme.onSurfaceVariant))),
        Text(value,
            style: TextStyle(fontWeight: FontWeight.w600, color: highlight ? brandGreenDark : theme.colorScheme.onSurface)),
      ]),
    );
  }
}

class _LinkRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  const _LinkRow({required this.icon, required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(children: [
          Icon(icon, size: 18, color: theme.colorScheme.primary),
          const SizedBox(width: 10),
          Expanded(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis)),
          Icon(Icons.chevron_right, size: 18, color: theme.colorScheme.onSurfaceVariant),
        ]),
      ),
    );
  }
}

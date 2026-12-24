import 'package:flutter/material.dart';

import 'l10n.dart';
import 'models.dart';
import 'screens/detail_screen.dart';
import 'screens/route_screen.dart';
import 'state.dart';
import 'util.dart';
import 'widgets.dart';

Future<void> showQuickSheet(BuildContext context, AppState state, AppLocation location) {
  // Eine Stelle für alle Einstiege: jede geöffnete Schnellansicht wird gezählt.
  state.track('pin_click', locationId: location.id);
  final l = state.l;
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => _QuickSheet(state: state, location: location, l: l),
  );
}

class _QuickSheet extends StatelessWidget {
  final AppState state;
  final AppLocation location;
  final L l;
  const _QuickSheet({required this.state, required this.location, required this.l});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isFav = state.isFavorite(location.id);
    return Container(
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Center(
              child: Container(width: 42, height: 4, decoration: BoxDecoration(color: theme.colorScheme.outlineVariant, borderRadius: BorderRadius.circular(2))),
            ),
            const SizedBox(height: 14),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              PlaceImage(location: location, size: 72, radius: 14, serverUrl: state.serverUrl),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(location.name, style: theme.textTheme.titleLarge, maxLines: 2, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 4),
                  Text(
                    [location.categoryName(state.languageCode), if (location.cuisine != null) location.cuisine!].join(' · '),
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                  ),
                ]),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close),
                tooltip: l.t('cancel'),
              ),
            ]),
            const SizedBox(height: 10),
            Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
              HalalBadge(status: location.halal.status, l: l),
              OpenBadge(openNow: location.openNow, hasHours: location.hasOpeningHours, l: l),
              if (location.distanceKm != null)
                Row(mainAxisSize: MainAxisSize.min, children: [
                  Icon(Icons.near_me_outlined, size: 14, color: theme.colorScheme.onSurfaceVariant),
                  const SizedBox(width: 4),
                  Text(formatDistance(location.distanceKm, l.t('km')), style: theme.textTheme.bodySmall),
                ]),
            ]),
            const SizedBox(height: 10),
            Row(children: [
              Icon(Icons.place_outlined, size: 16, color: theme.colorScheme.onSurfaceVariant),
              const SizedBox(width: 6),
              Expanded(child: Text(location.addressLine ?? location.city, style: theme.textTheme.bodyMedium)),
            ]),
            const SizedBox(height: 16),
            Row(children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: () {
                    state.track('route_click', locationId: location.id);
                    final nav = Navigator.of(context);
                    nav.pop();
                    nav.push(MaterialPageRoute(
                      builder: (_) => RouteScreen(state: state, location: location),
                    ));
                  },
                  icon: const Icon(Icons.directions, size: 18),
                  label: Text(l.t('routeStart')),
                ),
              ),
              const SizedBox(width: 10),
              OutlinedButton(
                onPressed: () => state.toggleFavorite(location),
                style: OutlinedButton.styleFrom(padding: const EdgeInsets.all(14)),
                child: Icon(isFav ? Icons.favorite : Icons.favorite_border, color: isFav ? const Color(0xFFE03B3B) : null),
              ),
            ]),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: TextButton(
                onPressed: () {
                  Navigator.of(context).pop();
                  Navigator.of(context).push(MaterialPageRoute(builder: (_) => DetailScreen(locationId: location.id, initial: location)));
                },
                child: Text(l.t('moreInfo')),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

Future<void> showFilterSheet(BuildContext context, AppState state) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setSheetState) {
        final l = state.l;
        final theme = Theme.of(ctx);
        void update(VoidCallback fn) {
          fn();
          setSheetState(() {});
          state.refresh();
        }

        return Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
          child: SafeArea(
            top: false,
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(l.t('filters'), style: theme.textTheme.titleLarge),
                const SizedBox(height: 16),
                Text(l.t('filterCategory'), style: theme.textTheme.titleSmall),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final cat in state.categories)
                    FilterChip(
                      label: Text(cat.name(state.languageCode)),
                      selected: state.categoryFilter.contains(cat.key),
                      onSelected: (_) => update(() => state.toggleCategory(cat.key)),
                    ),
                ]),
                const SizedBox(height: 18),
                Text(l.t('filterDistance'), style: theme.textTheme.titleSmall),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final km in [1.0, 5.0, 10.0, 25.0, 50.0])
                    ChoiceChip(
                      label: Text('$km ${l.t('km')}'),
                      selected: state.radiusKm == km,
                      onSelected: (_) => update(() => state.setRadius(state.radiusKm == km ? null : km)),
                    ),
                  ChoiceChip(
                    label: Text('${l.t('customRadius')}${state.radiusKm != null && !const [1.0, 5.0, 10.0, 25.0, 50.0].contains(state.radiusKm) ? ': ${state.radiusKm!.round()} ${l.t('km')}' : ''}'),
                    selected: state.radiusKm != null && !const [1.0, 5.0, 10.0, 25.0, 50.0].contains(state.radiusKm),
                    onSelected: (_) async {
                      final value = await showDialog<double>(
                        context: ctx,
                        builder: (dctx) {
                          double current = state.radiusKm ?? 15;
                          return AlertDialog(
                            title: Text(l.t('customRadius')),
                            content: StatefulBuilder(
                              builder: (dctx2, setDialogState) => Column(mainAxisSize: MainAxisSize.min, children: [
                                Text('${current.round()} ${l.t('km')}', style: Theme.of(dctx2).textTheme.titleMedium),
                                Slider(
                                  value: current, min: 1, max: 100, divisions: 99,
                                  onChanged: (v) => setDialogState(() => current = v),
                                ),
                              ]),
                            ),
                            actions: [
                              TextButton(onPressed: () => Navigator.pop(dctx), child: Text(l.t('cancel'))),
                              FilledButton(onPressed: () => Navigator.pop(dctx, current), child: Text(l.t('apply'))),
                            ],
                          );
                        },
                      );
                      if (value != null) update(() => state.setRadius(value));
                    },
                  ),
                ]),
                const SizedBox(height: 18),
                Text(l.t('filters'), style: theme.textTheme.titleSmall),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(l.t('filterOpenNow')),
                  value: state.openNowOnly,
                  onChanged: (_) => update(() => state.toggleFlag('openNow')),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(l.t('filterCertified')),
                  value: state.certifiedOnly,
                  onChanged: (_) => update(() => state.toggleFlag('certified')),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(l.t('filterNoAlcohol')),
                  value: state.noAlcoholOnly,
                  onChanged: (_) => update(() => state.toggleFlag('noAlcohol')),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(l.t('filterNoPork')),
                  value: state.noPorkOnly,
                  onChanged: (_) => update(() => state.toggleFlag('noPork')),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(l.t('filterUnstunned')),
                  value: state.unstunnedOnly,
                  onChanged: (_) => update(() => state.toggleFlag('unstunned')),
                ),
                if (state.issuers.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(l.t('filterIssuer'), style: theme.textTheme.titleSmall),
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    ChoiceChip(
                      label: Text(l.t('filterIssuerAll')),
                      selected: state.issuerFilter == null,
                      onSelected: (_) => update(() => state.setIssuerFilter(null)),
                    ),
                    for (final issuer in state.issuers)
                      ChoiceChip(
                        label: Text(issuer),
                        selected: state.issuerFilter == issuer,
                        onSelected: (selected) => update(() => state.setIssuerFilter(selected ? issuer : null)),
                      ),
                  ]),
                  const SizedBox(height: 10),
                ],
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(child: OutlinedButton(onPressed: () => update(state.resetFilters), child: Text(l.t('reset')))),
                  const SizedBox(width: 10),
                  Expanded(child: FilledButton(onPressed: () => Navigator.pop(ctx), child: Text(l.t('apply')))),
                ]),
              ]),
            ),
          ),
        );
      },
    ),
  );
}

Future<void> showCityPicker(BuildContext context, AppState state) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) {
      final l = state.l;
      final theme = Theme.of(ctx);
      return DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.7,
        maxChildSize: 0.92,
        builder: (ctx, controller) => Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.t('citySelect'), style: theme.textTheme.titleLarge),
              const SizedBox(height: 4),
              Text(l.t('citySelectHint'), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            ]),
          ),
          ListTile(
            leading: const Icon(Icons.my_location),
            title: Text(l.t('useMyLocation')),
            onTap: () async {
              Navigator.pop(ctx);
              await state.requestLocation();
            },
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView.builder(
              controller: controller,
              itemCount: state.cities.length,
              itemBuilder: (ctx2, i) {
                final city = state.cities[i];
                final selected = state.selectedCity == city.name;
                return ListTile(
                  title: Text(city.name),
                  subtitle: Text('${city.locationCount} ${l.t('resultCount')}'),
                  trailing: selected ? const Icon(Icons.check) : null,
                  selected: selected,
                  onTap: () {
                    state.setCity(city.name);
                    Navigator.pop(ctx);
                  },
                );
              },
            ),
          ),
        ]),
      );
    },
  );
}

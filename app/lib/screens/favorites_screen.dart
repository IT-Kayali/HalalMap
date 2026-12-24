import 'package:flutter/material.dart';

import '../models.dart';
import '../state.dart';
import '../util.dart';
import '../widgets.dart';
import 'detail_screen.dart';

class FavoritesScreen extends StatefulWidget {
  final AppState state;
  const FavoritesScreen({super.key, required this.state});

  @override
  State<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends State<FavoritesScreen> {
  String _sort = 'distance';

  @override
  Widget build(BuildContext context) {
    final state = widget.state;
    final l = state.l;
    final theme = Theme.of(context);
    final favorites = state.favorites.toList();
    if (_sort == 'city') {
      favorites.sort((a, b) => a.city.compareTo(b.city));
    } else if (_sort == 'name') {
      favorites.sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
    } else {
      favorites.sort((a, b) => (a.distanceKm ?? 1e9).compareTo(b.distanceKm ?? 1e9));
    }

    if (favorites.isEmpty) {
      return EmptyState(
        icon: Icons.favorite_border,
        title: l.t('favoritesEmpty'),
        subtitle: l.t('favoritesEmptyHint'),
      );
    }

    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
        child: Row(children: [
          Text('${favorites.length} ${l.t('resultCount')}',
              style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, fontWeight: FontWeight.w600)),
          const Spacer(),
          PopupMenuButton<String>(
            initialValue: _sort,
            onSelected: (v) => setState(() => _sort = v),
            itemBuilder: (_) => [
              PopupMenuItem(value: 'distance', child: Text(l.t('sortDistance'))),
              PopupMenuItem(value: 'name', child: Text(l.t('sortName'))),
              PopupMenuItem(value: 'city', child: Text(l.t('sortCity'))),
            ],
            child: Chip(
              avatar: const Icon(Icons.sort, size: 16),
              label: Text(switch (_sort) {
                'name' => l.t('sortName'),
                'city' => l.t('sortCity'),
                _ => l.t('sortDistance'),
              }),
            ),
          ),
        ]),
      ),
      Expanded(
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          itemCount: favorites.length,
          separatorBuilder: (_, _) => const SizedBox(height: 10),
          itemBuilder: (context, i) {
            final AppLocation loc = favorites[i];
            return Column(children: [
              LocationCard(
                location: loc,
                state: state,
                onFavorite: () async {
                  await state.toggleFavorite(loc);
                  if (mounted) setState(() {});
                },
                onTap: () async {
                  await Navigator.of(context).push(MaterialPageRoute(builder: (_) => DetailScreen(locationId: loc.id, initial: loc)));
                  if (mounted) setState(() {});
                },
              ),
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Row(children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => openRoute(loc.lat, loc.lng, loc.name),
                      icon: const Icon(Icons.directions, size: 18),
                      label: Text(l.t('routeStart')),
                    ),
                  ),
                ]),
              ),
            ]);
          },
        ),
      ),
    ]);
  }
}

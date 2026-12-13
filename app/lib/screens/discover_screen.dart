import 'package:flutter/material.dart';

import '../models.dart';
import '../sheets.dart';
import '../state.dart';
import '../widgets.dart';
import 'detail_screen.dart';

class DiscoverScreen extends StatefulWidget {
  final AppState state;
  const DiscoverScreen({super.key, required this.state});

  @override
  State<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends State<DiscoverScreen> {
  final TextEditingController _controller = TextEditingController();

  @override
  void initState() {
    super.initState();
    _controller.text = widget.state.query;
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = widget.state;
    final l = state.l;
    final theme = Theme.of(context);
    final results = state.visible;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
        child: Row(children: [
          Expanded(
            child: TextField(
              controller: _controller,
              decoration: InputDecoration(
                hintText: l.t('searchHint'),
                prefixIcon: const Icon(Icons.search),
                suffixIcon: _controller.text.isEmpty
                    ? null
                    : IconButton(
                        icon: const Icon(Icons.clear),
                        onPressed: () {
                          _controller.clear();
                          state.setQuery('');
                          setState(() {});
                        },
                      ),
              ),
              onChanged: (v) {
                state.setQuery(v);
                setState(() {});
              },
            ),
          ),
          const SizedBox(width: 8),
          IconButton.filledTonal(
            onPressed: () => showFilterSheet(context, state).then((_) => setState(() {})),
            icon: Badge(isLabelVisible: state.hasActiveFilters, child: const Icon(Icons.tune)),
            tooltip: l.t('filters'),
          ),
        ]),
      ),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(children: [
          for (final cat in state.categories) ...[
            FilterChip(
              label: Text(cat.name(state.languageCode)),
              selected: state.categoryFilter.contains(cat.key),
              onSelected: (_) {
                state.toggleCategory(cat.key);
                setState(() {});
              },
            ),
            const SizedBox(width: 8),
          ],
          PopupMenuButton<String>(
            initialValue: state.sort,
            onSelected: (v) {
              state.setSort(v);
              setState(() {});
            },
            itemBuilder: (_) => [
              PopupMenuItem(value: 'distance', child: Text(l.t('sortDistance'))),
              PopupMenuItem(value: 'name', child: Text(l.t('sortName'))),
              PopupMenuItem(value: 'city', child: Text(l.t('sortCity'))),
            ],
            child: Chip(
              avatar: const Icon(Icons.sort, size: 16),
              label: Text(switch (state.sort) {
                'name' => l.t('sortName'),
                'city' => l.t('sortCity'),
                _ => l.t('sortDistance'),
              }),
            ),
          ),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 6),
        child: Row(children: [
          Text('${results.length} ${l.t('resultCount')}',
              style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, fontWeight: FontWeight.w600)),
          const Spacer(),
          if (state.hasActiveFilters)
            TextButton(
              onPressed: () {
                state.resetFilters();
                _controller.clear();
                setState(() {});
              },
              child: Text(l.t('reset')),
            ),
        ]),
      ),
      Expanded(
        child: results.isEmpty
            ? EmptyState(
                icon: Icons.search_off,
                title: l.t('noResults'),
                subtitle: l.t('noResultsHint'),
              )
            : ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                itemCount: results.length,
                separatorBuilder: (_, _) => const SizedBox(height: 10),
                itemBuilder: (context, i) {
                  final AppLocation loc = results[i];
                  return LocationCard(
                    location: loc,
                    state: state,
                    onFavorite: () {
                      state.toggleFavorite(loc);
                      setState(() {});
                    },
                    onTap: () async {
                      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => DetailScreen(locationId: loc.id, initial: loc)));
                      setState(() {});
                    },
                  );
                },
              ),
      ),
    ]);
  }
}

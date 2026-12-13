import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../models.dart';
import '../sheets.dart';
import '../state.dart';
import '../theme.dart';
import '../util.dart';
import '../widgets.dart';

class MapScreen extends StatefulWidget {
  final AppState state;
  final VoidCallback onSwitchToList;
  const MapScreen({super.key, required this.state, required this.onSwitchToList});

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  final MapController _controller = MapController();
  double _zoom = 5.6;
  double _rotation = 0;
  bool _movedToUser = false;

  AppState get state => widget.state;

  @override
  void initState() {
    super.initState();
    state.addListener(_onStateChanged);
  }

  @override
  void dispose() {
    state.removeListener(_onStateChanged);
    super.dispose();
  }

  void _onStateChanged() {
    if (!mounted) return;
    if (state.hasPosition && !_movedToUser) {
      _movedToUser = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _controller.move(LatLng(state.userLat!, state.userLng!), 13);
      });
    }
    setState(() {});
  }

  LatLng get _initialCenter {
    if (state.hasPosition) return LatLng(state.userLat!, state.userLng!);
    if (state.selectedCity != null) {
      final city = state.cities.where((c) => c.name == state.selectedCity).toList();
      if (city.isNotEmpty) return LatLng(city.first.lat, city.first.lng);
    }
    return const LatLng(51.163, 10.447); // Deutschland
  }

  List<_Cluster> _cluster(List<AppLocation> points) {
    final cell = (360 / (256 * math.pow(2, _zoom))) * 74;
    final buckets = <String, List<AppLocation>>{};
    for (final p in points) {
      final key = '${(p.lat / cell).floor()}:${(p.lng / cell).floor()}';
      buckets.putIfAbsent(key, () => []).add(p);
    }
    return buckets.values.map((group) {
      final lat = group.map((p) => p.lat).reduce((a, b) => a + b) / group.length;
      final lng = group.map((p) => p.lng).reduce((a, b) => a + b) / group.length;
      return _Cluster(LatLng(lat, lng), group);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final l = state.l;
    final locations = state.visible;
    final clusters = _cluster(locations);
    final tileUrl = (state.config['map']?['tileUrl'] as String?) ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    final attribution = (state.config['map']?['attribution'] as String?) ?? '© OpenStreetMap';

    return Stack(children: [
      FlutterMap(
        mapController: _controller,
        options: MapOptions(
          initialCenter: _initialCenter,
          initialZoom: state.hasPosition ? 13 : 5.6,
          minZoom: 4,
          maxZoom: 18,
          onPositionChanged: (camera, hasGesture) {
            if ((camera.zoom - _zoom).abs() > 0.01 && hasGesture) {
              setState(() => _zoom = camera.zoom);
            }
            if ((camera.rotation - _rotation).abs() > 0.5) {
              setState(() => _rotation = camera.rotation);
            }
          },
          onTap: (_, _) => FocusScope.of(context).unfocus(),
        ),
        children: [
          TileLayer(
            urlTemplate: tileUrl,
            userAgentPackageName: 'de.halalmap.app',
            tileProvider: NetworkTileProvider(),
          ),
          MarkerLayer(
            markers: clusters.map((cluster) {
              final single = cluster.locations.length == 1;
              final loc = cluster.locations.first;
              return Marker(
                point: cluster.center,
                width: single ? 46 : 56,
                height: single ? 56 : 56,
                alignment: Alignment.topCenter,
                child: GestureDetector(
                  onTap: () {
                    if (single) {
                      state.track('pin_click', locationId: loc.id);
                      showQuickSheet(context, state, loc);
                    } else {
                      _controller.move(cluster.center, math.min(_zoom + 2, 17));
                    }
                  },
                  child: single ? _Pin(location: loc) : _ClusterPin(count: cluster.locations.length),
                ),
              );
            }).toList(),
          ),
          // Quellenhinweis dauerhaft sichtbar unten links, damit ihn die
          // runden Kartenknöpfe rechts nicht verdecken (OSM-Vorgabe).
          SimpleAttributionLayer.singleLink(
            text: attribution,
            alignment: Alignment.bottomLeft,
          ),
        ],
      ),
      SafeArea(
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: Row(children: [
              Expanded(child: _SearchBar(state: state)),
              const SizedBox(width: 8),
              _RoundButton(
                icon: Icons.tune,
                badge: state.hasActiveFilters,
                onTap: () => showFilterSheet(context, state),
              ),
            ]),
          ),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(children: [
              _CityChip(state: state),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(color: Theme.of(context).colorScheme.surface, borderRadius: BorderRadius.circular(999)),
                child: Text('${locations.length} ${l.t('resultCount')}',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.onSurfaceVariant)),
              ),
            ]),
          ),
        ]),
      ),
      Positioned(
        right: 16,
        bottom: 22,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          MapCompass(rotation: _rotation, onTap: () => _controller.rotate(0)),
          const SizedBox(height: 10),
          _RoundButton(icon: Icons.view_list_rounded, onTap: widget.onSwitchToList, tooltip: l.t('listView')),
          const SizedBox(height: 10),
          _RoundButton(
            icon: Icons.my_location,
            filled: true,
            tooltip: l.t('useMyLocation'),
            onTap: () async {
              final ok = await state.requestLocation();
              if (!context.mounted) return;
              if (ok) {
                _controller.move(LatLng(state.userLat!, state.userLng!), 13.5);
              } else {
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.t('locationDeniedHint'))));
              }
            },
          ),
        ]),
      ),
    ]);
  }
}

class _Cluster {
  final LatLng center;
  final List<AppLocation> locations;
  _Cluster(this.center, this.locations);
}

class _Pin extends StatelessWidget {
  final AppLocation location;
  const _Pin({required this.location});

  @override
  Widget build(BuildContext context) {
    final color = colorFromHex(location.categoryColor);
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Container(
        width: 40, height: 40,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 2.5),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 6, offset: const Offset(0, 3))],
        ),
        child: Icon(categoryIcon(location.category), color: Colors.white, size: 20),
      ),
      CustomPaint(size: const Size(12, 8), painter: _PinTail(color)),
    ]);
  }
}

class _PinTail extends CustomPainter {
  final Color color;
  _PinTail(this.color);
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color;
    final path = ui.Path()
      ..moveTo(0, 0)
      ..lineTo(size.width, 0)
      ..lineTo(size.width / 2, size.height)
      ..close();
    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant _PinTail oldDelegate) => oldDelegate.color != color;
}

class _ClusterPin extends StatelessWidget {
  final int count;
  const _ClusterPin({required this.count});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 48, height: 48,
        decoration: BoxDecoration(
          color: brandGreen,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 3),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 8, offset: const Offset(0, 3))],
        ),
        child: Center(child: Text('$count', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 15))),
      ),
    );
  }
}

class _SearchBar extends StatelessWidget {
  final AppState state;
  const _SearchBar({required this.state});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return GestureDetector(
      onTap: () => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        builder: (ctx) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              autofocus: true,
              decoration: InputDecoration(
                hintText: state.l.t('searchHint'),
                prefixIcon: const Icon(Icons.search),
              ),
              onChanged: state.setQuery,
              onSubmitted: (_) => Navigator.pop(ctx),
            ),
          ),
        ),
      ),
      child: Container(
        height: 50,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(
          color: theme.colorScheme.surface,
          borderRadius: BorderRadius.circular(16),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 14, offset: const Offset(0, 4))],
        ),
        child: Row(children: [
          Icon(Icons.search, size: 20, color: theme.colorScheme.onSurfaceVariant),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              state.query.isEmpty ? state.l.t('searchHint') : state.query,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: state.query.isEmpty ? theme.colorScheme.onSurfaceVariant : theme.colorScheme.onSurface, fontSize: 14),
            ),
          ),
        ]),
      ),
    );
  }
}

class _CityChip extends StatelessWidget {
  final AppState state;
  const _CityChip({required this.state});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final label = state.selectedCity ?? (state.hasPosition ? state.l.t('nearby') : state.l.t('citySelect'));
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: () => showCityPicker(context, state),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: theme.colorScheme.surface,
          borderRadius: BorderRadius.circular(999),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.07), blurRadius: 10, offset: const Offset(0, 3))],
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(Icons.location_city, size: 15, color: theme.colorScheme.primary),
          const SizedBox(width: 6),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 180),
            child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
          ),
          const Icon(Icons.expand_more, size: 16),
        ]),
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final bool filled;
  final bool badge;
  final String? tooltip;
  const _RoundButton({required this.icon, required this.onTap, this.filled = false, this.badge = false, this.tooltip});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final button = Material(
      color: filled ? theme.colorScheme.primary : theme.colorScheme.surface,
      borderRadius: BorderRadius.circular(16),
      elevation: 3,
      shadowColor: Colors.black.withValues(alpha: 0.2),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: SizedBox(
          width: 50, height: 50,
          child: Stack(alignment: Alignment.center, children: [
            Icon(icon, color: filled ? theme.colorScheme.onPrimary : theme.colorScheme.onSurface, size: 22),
            if (badge)
              Positioned(
                top: 12, right: 12,
                child: Container(width: 8, height: 8, decoration: const BoxDecoration(color: Color(0xFFE03B3B), shape: BoxShape.circle)),
              ),
          ]),
        ),
      ),
    );
    return tooltip == null ? button : Tooltip(message: tooltip!, child: button);
  }
}

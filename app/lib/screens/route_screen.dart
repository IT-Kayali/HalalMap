import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../models.dart';
import '../state.dart';
import '../util.dart';

/// Zeigt die Strecke vom eigenen Standort zu einem Standort in der App.
///
/// Ohne eingetragenen Routendienst wird nur die Luftlinie gezeichnet und das
/// auch so benannt. Es werden keine Fahrzeiten geschätzt: Entfernung und Dauer
/// kommen ausschließlich aus der Antwort des Dienstes.
class RouteScreen extends StatefulWidget {
  final AppState state;
  final AppLocation location;
  const RouteScreen({super.key, required this.state, required this.location});

  @override
  State<RouteScreen> createState() => _RouteScreenState();
}

class _RouteScreenState extends State<RouteScreen> {
  bool _loading = false;
  String? _error;
  double? _meters;
  double? _seconds;
  List<LatLng> _line = const [];

  AppState get state => widget.state;

  String get _service {
    final routing = state.config['routing'];
    if (routing is Map && routing['url'] is String) return (routing['url'] as String).trim();
    return '';
  }

  @override
  void initState() {
    super.initState();
    _prepare();
  }

  Future<void> _prepare() async {
    final from = _from;
    if (from == null) return;
    if (_service.isEmpty) {
      setState(() => _line = [from, _to]);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final base = _service.endsWith('/') ? _service.substring(0, _service.length - 1) : _service;
      final uri = Uri.parse(
        '$base/route/v1/driving/${from.longitude},${from.latitude};${_to.longitude},${_to.latitude}'
        '?overview=full&geometries=geojson',
      );
      final res = await http.get(uri).timeout(const Duration(seconds: 12));
      if (res.statusCode != 200) throw Exception('HTTP ${res.statusCode}');
      final data = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
      final routes = (data['routes'] as List?) ?? const [];
      if (routes.isEmpty) throw Exception('keine Route');
      final route = routes.first as Map<String, dynamic>;
      final coords = ((route['geometry'] as Map?)?['coordinates'] as List?) ?? const [];
      final line = coords.whereType<List>().where((c) => c.length >= 2).map((c) => LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble())).toList();
      setState(() {
        _meters = (route['distance'] as num?)?.toDouble();
        _seconds = (route['duration'] as num?)?.toDouble();
        _line = line.isEmpty ? [from, _to] : line;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'failed';
        _line = [from, _to];
        _loading = false;
      });
    }
  }

  LatLng? get _from => state.hasPosition ? LatLng(state.userLat!, state.userLng!) : null;
  LatLng get _to => LatLng(widget.location.lat, widget.location.lng);

  String _distanceText() {
    if (_meters != null) {
      final km = _meters! / 1000;
      return km < 1 ? '${_meters!.round()} m' : '${km.toStringAsFixed(1)} km';
    }
    final from = _from;
    if (from == null) return '–';
    final km = distanceKm(from.latitude, from.longitude, _to.latitude, _to.longitude);
    return km < 1 ? '${(km * 1000).round()} m' : '${km.toStringAsFixed(1)} km';
  }

  String _durationText() {
    if (_seconds == null) return '–';
    final minutes = (_seconds! / 60).round();
    if (minutes < 60) return '$minutes min';
    final h = minutes ~/ 60;
    final m = minutes % 60;
    return '$h h $m min';
  }

  @override
  Widget build(BuildContext context) {
    final l = state.l;
    final theme = Theme.of(context);
    final from = _from;
    final points = _line.isEmpty ? [if (from != null) from, _to] : _line;

    return Scaffold(
      appBar: AppBar(title: Text(l.t('routeTitle'))),
      body: Column(
        children: [
          Expanded(
            child: FlutterMap(
              options: MapOptions(
                initialCenter: _to,
                initialZoom: 12,
                onMapReady: () {},
              ),
              children: [
                TileLayer(
                  urlTemplate: (state.config['map']?['tileUrl'] as String?) ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'de.halalmap.app',
                ),
                if (points.length > 1)
                  PolylineLayer(polylines: [
                    Polyline(
                      points: points,
                      strokeWidth: 5,
                      color: theme.colorScheme.primary,
                      borderStrokeWidth: 1.5,
                      borderColor: Colors.white,
                    ),
                  ]),
                MarkerLayer(markers: [
                  if (from != null)
                    Marker(
                      point: from,
                      width: 26,
                      height: 26,
                      child: Icon(Icons.my_location_rounded, color: theme.colorScheme.primary, size: 24),
                    ),
                  Marker(
                    point: _to,
                    width: 40,
                    height: 40,
                    child: Icon(Icons.place_rounded, color: theme.colorScheme.error, size: 36),
                  ),
                ]),
                SimpleAttributionLayer.singleLink(
                  text: (state.config['map']?['attribution'] as String?) ?? '© OpenStreetMap',
                  alignment: Alignment.bottomLeft,
                ),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(widget.location.name, style: theme.textTheme.titleMedium, maxLines: 2, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 10),
                  if (_loading)
                    Row(children: [
                      const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                      const SizedBox(width: 10),
                      Text(l.t('routeLoading')),
                    ])
                  else if (from == null)
                    Row(children: [
                      Icon(Icons.info_outline, size: 18, color: theme.colorScheme.onSurfaceVariant),
                      const SizedBox(width: 8),
                      Expanded(child: Text(l.t('locationDeniedHint'), style: theme.textTheme.bodyMedium)),
                    ])
                  else
                    Row(children: [
                      _metric(theme, Icons.straighten_rounded, l.t('routeDistance'), _distanceText()),
                      const SizedBox(width: 24),
                      if (_seconds != null) _metric(theme, Icons.schedule_rounded, l.t('routeDuration'), _durationText()),
                    ]),
                  const SizedBox(height: 8),
                  Text(
                    _service.isEmpty
                        ? l.t('routeNoService')
                        : (_error != null ? l.t('routeFailed') : l.t('routeDirect')),
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4),
                  ),
                  const SizedBox(height: 14),
                  Row(children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: () => openRoute(widget.location.lat, widget.location.lng, widget.location.name),
                        icon: const Icon(Icons.navigation_rounded),
                        label: Text(l.t('routeOpenExternal')),
                      ),
                    ),
                  ]),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _metric(ThemeData theme, IconData icon, String label, String value) {
    return Row(children: [
      Icon(icon, size: 18, color: theme.colorScheme.onSurfaceVariant),
      const SizedBox(width: 6),
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
        Text(value, style: theme.textTheme.titleMedium),
      ]),
    ]);
  }
}

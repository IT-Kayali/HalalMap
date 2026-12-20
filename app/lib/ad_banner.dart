import 'package:cached_network_image/cached_network_image.dart';
import 'dart:async';
import 'package:flutter/material.dart';

import 'state.dart';
import 'util.dart';

/// Werbebanner über der unteren Navigation.
/// Zeigt nur, was der Server liefert: keine Kampagne, keine Fläche. Jede Anzeige ist
/// als Werbung gekennzeichnet, Anzeigen und Klicks werden gemeldet.
class AdBanner extends StatefulWidget {
  final AppState state;
  const AdBanner({super.key, required this.state});

  @override
  State<AdBanner> createState() => _AdBannerState();
}

class _AdBannerState extends State<AdBanner> {
  Timer? _timer;
  int _index = 0;
  final Set<int> _reportedImpressions = {};

  @override
  void initState() {
    super.initState();
    widget.state.addListener(_onChange);
    _restart();
  }

  @override
  void dispose() {
    _timer?.cancel();
    widget.state.removeListener(_onChange);
    super.dispose();
  }

  void _onChange() {
    if (!mounted) return;
    setState(() {});
    _restart();
  }

  void _restart() {
    _timer?.cancel();
    final ads = widget.state.ads;
    if (ads.length <= 1) return;
    final seconds = widget.state.adRotationSeconds.clamp(3, 60);
    _timer = Timer.periodic(Duration(seconds: seconds), (_) {
      if (!mounted) return;
      setState(() => _index = (_index + 1) % widget.state.ads.length);
    });
  }

  void _reportImpression(int campaignId) {
    if (_reportedImpressions.contains(campaignId)) return;
    _reportedImpressions.add(campaignId);
    widget.state.track('ad_impression', campaignId: campaignId);
  }

  @override
  Widget build(BuildContext context) {
    final ads = widget.state.ads;
    if (ads.isEmpty) return const SizedBox.shrink();
    final ad = ads[_index % ads.length];
    final campaignId = (ad['campaignId'] as num?)?.toInt() ?? 0;
    final theme = Theme.of(context);
    _reportImpression(campaignId);
    final imageUrl = ad['imageUrl'] as String?;
    String? resolved;
    if (imageUrl != null && imageUrl.isNotEmpty) {
      if (imageUrl.startsWith('http')) {
        resolved = imageUrl;
      } else if (imageUrl.startsWith('/') && widget.state.serverUrl.isNotEmpty) {
        var base = widget.state.serverUrl.trim();
        if (base.endsWith('/')) base = base.substring(0, base.length - 1);
        resolved = '$base$imageUrl';
      }
    }

    return Material(
      color: theme.colorScheme.surface,
      child: InkWell(
        onTap: () {
          widget.state.track('ad_click', campaignId: campaignId);
          final target = ad['targetUrl'] as String?;
          if (target != null) openWebsite(target);
        },
        child: Container(
          height: 64,
          margin: const EdgeInsets.fromLTRB(12, 6, 12, 6),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            color: theme.colorScheme.surfaceContainerHighest,
          ),
          clipBehavior: Clip.antiAlias,
          child: Row(children: [
            Expanded(
              child: Stack(children: [
                if (resolved != null)
                  Positioned.fill(child: Image(image: CachedNetworkImageProvider(resolved), fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox.shrink()))
                else
                  Positioned.fill(child: Container(color: theme.colorScheme.primaryContainer)),
                Positioned(
                  left: 8,
                  top: 6,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(4)),
                    child: const Text('Anzeige', style: TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w600, letterSpacing: 0.3)),
                  ),
                ),
                if (resolved == null)
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      child: Text(
                        (ad['title'] as String?) ?? '',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontWeight: FontWeight.w700, color: theme.colorScheme.onPrimaryContainer),
                      ),
                    ),
                  ),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Icon(Icons.chevron_right, color: theme.colorScheme.onSurfaceVariant),
            ),
          ]),
        ),
      ),
    );
  }
}

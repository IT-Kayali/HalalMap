import 'package:flutter/material.dart';

import 'state.dart';
import 'util.dart';

/// Werbe-Popup in der App. Wird nur gezeigt, wenn es im Admin-Panel
/// eingeschaltet ist, eine passende Kampagne existiert und die lokale
/// Häufigkeitsregel es zulässt. Abschaltbar, deutlich als Anzeige gekennzeichnet.
Future<void> maybeShowAdPopup(BuildContext context, AppState state) async {
  final ad = state.takeAdPopup();
  if (ad == null) return;
  await state.markAdPopupShown();
  state.track('ad_impression', campaignId: (ad['campaignId'] as num?)?.toInt());
  if (!context.mounted) return;
  await showDialog<void>(
    context: context,
    barrierDismissible: true,
    builder: (ctx) => AdPopupDialog(state: state, ad: ad),
  );
}

class AdPopupDialog extends StatelessWidget {
  final AppState state;
  final Map<String, dynamic> ad;
  const AdPopupDialog({super.key, required this.state, required this.ad});

  @override
  Widget build(BuildContext context) {
    final l = state.l;
    final theme = Theme.of(context);
    final imageUrl = (ad['imageUrl'] as String?) ?? '';
    final target = (ad['targetUrl'] as String?) ?? '';
    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Stack(children: [
            ClipRRect(
              borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
              child: imageUrl.isEmpty
                  ? Container(height: 140, color: theme.colorScheme.surfaceContainerHighest)
                  : Image.network(
                      imageUrl,
                      height: 160,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(height: 140, color: theme.colorScheme.surfaceContainerHighest),
                    ),
            ),
            Positioned(
              top: 8,
              left: 8,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(6)),
                child: Text(l.t('adLabel'), style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600)),
              ),
            ),
            Positioned(
              top: 4,
              right: 4,
              child: IconButton(
                tooltip: l.t('close'),
                icon: const Icon(Icons.close, color: Colors.white, shadows: [Shadow(blurRadius: 4)]),
                onPressed: () => Navigator.of(context).pop(),
              ),
            ),
          ]),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 14, 18, 6),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text((ad['title'] as String?) ?? '', style: theme.textTheme.titleMedium),
                if ((ad['sponsor'] as String?)?.isNotEmpty == true) ...[
                  const SizedBox(height: 2),
                  Text(ad['sponsor'] as String, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                ],
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 4, 18, 16),
            child: Column(children: [
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: target.isEmpty
                      ? null
                      : () {
                          state.track('ad_click', campaignId: (ad['campaignId'] as num?)?.toInt());
                          openWebsite(target);
                          Navigator.of(context).pop();
                        },
                  child: Text(l.t('learnMore')),
                ),
              ),
              TextButton(
                onPressed: () async {
                  await state.optOutAdPopup();
                  if (context.mounted) Navigator.of(context).pop();
                },
                child: Text(l.t('adPopupOptOut')),
              ),
            ]),
          ),
        ],
      ),
    );
  }
}

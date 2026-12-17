import 'package:flutter/material.dart';

import 'l10n.dart';
import 'models.dart';
import 'state.dart';

/// Meldung aus der App: geschlossen, Änderung, neu eröffnet oder fehlendes Geschäft.
/// Alles landet als Ticket im Admin-Panel, nichts wird automatisch übernommen.
Future<void> showReportSheet(BuildContext context, AppState state, {AppLocation? location}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _ReportSheet(state: state, location: location),
  );
}

class _ReportSheet extends StatefulWidget {
  final AppState state;
  final AppLocation? location;
  const _ReportSheet({required this.state, required this.location});

  @override
  State<_ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends State<_ReportSheet> {
  late String _kind = widget.location == null ? 'add' : 'change';
  final _message = TextEditingController();
  final _name = TextEditingController();
  final _city = TextEditingController();
  final _address = TextEditingController();
  final _contact = TextEditingController();
  bool _sending = false;
  String? _error;

  @override
  void dispose() {
    _message.dispose();
    _name.dispose();
    _city.dispose();
    _address.dispose();
    _contact.dispose();
    super.dispose();
  }

  L get l => widget.state.l;

  bool get _needsPlaceFields => _kind == 'add' || _kind == 'new';

  Future<void> _submit() async {
    final text = _message.text.trim();
    if (text.length < 5) {
      setState(() => _error = l.t('reportNeedsText'));
      return;
    }
    if (_needsPlaceFields && _name.text.trim().isEmpty) {
      setState(() => _error = l.t('reportNeedsName'));
      return;
    }
    if (widget.state.serverUrl.trim().isEmpty) {
      setState(() => _error = l.t('offlineBanner'));
      return;
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await widget.state.sendTicket(
        kind: _kind,
        message: text,
        locationId: widget.location?.id,
        name: _needsPlaceFields ? _name.text.trim() : null,
        city: _needsPlaceFields ? _city.text.trim() : null,
        address: _needsPlaceFields ? _address.text.trim() : null,
        contact: _contact.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.t('reportThanks'))));
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _sending = false;
        _error = l.t('offlineBanner');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final place = widget.location;
    final kinds = <(String, String)>[
      if (place != null) ('closed', l.t('reportKindClosed')),
      if (place != null) ('change', l.t('reportKindChange')),
      if (place != null) ('new', l.t('reportKindNew')),
      if (place == null) ('add', l.t('reportKindAdd')),
    ];
    return Container(
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: EdgeInsets.fromLTRB(16, 10, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Center(
                child: Container(width: 42, height: 4, decoration: BoxDecoration(color: theme.colorScheme.outlineVariant, borderRadius: BorderRadius.circular(2))),
              ),
              const SizedBox(height: 14),
              Text(l.t('reportTitle'), style: theme.textTheme.titleLarge),
              if (place != null)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(place.name, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                ),
              const SizedBox(height: 14),
              Text(l.t('reportChooseKind'), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final k in kinds)
                  ChoiceChip(
                    label: Text(k.$2),
                    selected: _kind == k.$1,
                    onSelected: (_) => setState(() => _kind = k.$1),
                  ),
              ]),
              if (_needsPlaceFields) ...[
                const SizedBox(height: 12),
                TextField(
                  controller: _name,
                  textCapitalization: TextCapitalization.words,
                  decoration: InputDecoration(labelText: l.t('reportName'), border: const OutlineInputBorder()),
                ),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(
                    child: TextField(
                      controller: _city,
                      textCapitalization: TextCapitalization.words,
                      decoration: InputDecoration(labelText: l.t('reportCity'), border: const OutlineInputBorder()),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _address,
                      decoration: InputDecoration(labelText: l.t('reportAddress'), border: const OutlineInputBorder()),
                    ),
                  ),
                ]),
              ],
              const SizedBox(height: 12),
              TextField(
                controller: _message,
                minLines: 3,
                maxLines: 5,
                decoration: InputDecoration(
                  labelText: l.t('reportMessage'),
                  hintText: l.t('reportHint2'),
                  border: const OutlineInputBorder(),
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _contact,
                decoration: InputDecoration(labelText: l.t('reportContact'), border: const OutlineInputBorder()),
              ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                ),
              const SizedBox(height: 14),
              Row(children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _sending ? null : () => Navigator.of(context).pop(),
                    child: Text(l.t('cancel')),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    onPressed: _sending ? null : _submit,
                    child: _sending
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : Text(l.t('reportSend')),
                  ),
                ),
              ]),
            ]),
          ),
        ),
      ),
    );
  }
}

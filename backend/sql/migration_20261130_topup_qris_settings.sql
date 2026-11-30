-- ===================================================================
-- MIGRATION SCRIPT: Opsi Top Up QRIS & Pengaturan Metode Top Up
-- Tanggal: 2026-11-30
-- Jalankan di phpMyAdmin pada database kreditpay aktif
-- ===================================================================

INSERT IGNORE INTO app_settings (setting_key, setting_value, description) VALUES
('topup_method_mode', 'bank', 'Metode top up user: bank, qris, atau both'),
('topup_qris_image', '', 'Path gambar QRIS untuk pembayaran Top Up'),
('topup_qris_label', 'QRIS Fastkredit', 'Label / nama merchant QRIS Top Up');

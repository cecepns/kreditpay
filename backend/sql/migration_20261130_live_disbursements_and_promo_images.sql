-- ===================================================================
-- MIGRATION SCRIPT: Live Pencairan & Promo Banner Gambar
-- Tanggal: 2026-11-30
-- Jalankan di phpMyAdmin pada database kreditpay aktif
-- ===================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS AddColumnIfNotExists $$
CREATE PROCEDURE AddColumnIfNotExists(
    IN tableName VARCHAR(64),
    IN columnName VARCHAR(64),
    IN columnDefinition TEXT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = tableName
          AND COLUMN_NAME = columnName
    ) THEN
        SET @sqlStatement = CONCAT('ALTER TABLE ', tableName, ' ADD COLUMN ', columnName, ' ', columnDefinition);
        PREPARE stmt FROM @sqlStatement;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END $$

DROP PROCEDURE IF EXISTS AddIndexIfNotExists $$
CREATE PROCEDURE AddIndexIfNotExists(
    IN tableName VARCHAR(64),
    IN indexName VARCHAR(64),
    IN indexCols TEXT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = tableName
          AND INDEX_NAME = indexName
    ) THEN
        SET @sqlStatement = CONCAT('ALTER TABLE ', tableName, ' ADD INDEX ', indexName, ' (', indexCols, ')');
        PREPARE stmt FROM @sqlStatement;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END $$

DELIMITER ;

-- 1. Tambah kolom promo_type & image pada tabel promos
CALL AddColumnIfNotExists('promos', 'promo_type', "ENUM('card','image') NOT NULL DEFAULT 'card' AFTER id");
CALL AddColumnIfNotExists('promos', 'image', 'VARCHAR(255) NULL AFTER style');
CALL AddIndexIfNotExists('promos', 'idx_promo_type', 'promo_type');

-- 2. Buat tabel live_disbursements untuk ticker Live Pencairan
CREATE TABLE IF NOT EXISTS live_disbursements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  amount DECIMAL(18,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ld_active (is_active),
  INDEX idx_ld_sort (sort_order)
) ENGINE=InnoDB;

-- 3. Seed data awal live_disbursements jika masih kosong
INSERT INTO live_disbursements (name, amount, is_active, sort_order)
SELECT * FROM (
  SELECT 'Agus Laxxxx' AS name, 50000000 AS amount, 1 AS is_active, 1 AS sort_order UNION ALL
  SELECT 'Siti Rahxxxx', 25000000, 1, 2 UNION ALL
  SELECT 'Budi Sanxxxx', 75000000, 1, 3 UNION ALL
  SELECT 'Dewi Lesxxxx', 30000000, 1, 4 UNION ALL
  SELECT 'Rizki Prxxxx', 100000000, 1, 5
) AS tmp
WHERE NOT EXISTS (SELECT 1 FROM live_disbursements LIMIT 1);

-- 4. Default mode promo di app_settings ('card' | 'image')
INSERT IGNORE INTO app_settings (setting_key, setting_value, description) VALUES
('promo_display_mode', 'card', 'Mode tampilan Info & Promo di Beranda user: card atau image'),
('live_disbursements_enabled', '1', 'Tampilkan ticker Live Pencairan di Beranda user (1=ya, 0=tidak)');

DROP PROCEDURE IF EXISTS AddColumnIfNotExists;
DROP PROCEDURE IF EXISTS AddIndexIfNotExists;

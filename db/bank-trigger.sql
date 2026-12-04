CREATE TRIGGER bank_ledger_apply AFTER INSERT ON bank_ledger
BEGIN
  SELECT CASE WHEN typeof(new.units)<>'integer' OR new.units NOT BETWEEN 1 AND 1000000
    OR COALESCE((
      (new.kind='transfer' AND new.sender IS NOT NULL AND new.recipient IS NOT NULL AND new.sender<>new.recipient AND new.note IS NULL)
      OR (new.kind='reward' AND new.sender IS NULL AND new.recipient IS NOT NULL AND new.note IS NULL)
      OR (new.kind='cosmetic' AND new.sender IS NOT NULL AND new.recipient IS NULL
        AND ((new.note='amber' AND new.units=25) OR (new.note='badge' AND new.units=50)))
    ),0)=0 THEN RAISE(ABORT,'Invalid Cyber Units ledger entry') END;
  SELECT CASE WHEN new.sender IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM creators WHERE owner=new.sender AND credits>=new.units
  ) THEN RAISE(ABORT,'Insufficient Cyber Units') END;
  SELECT CASE WHEN new.recipient IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM creators WHERE owner=new.recipient AND credits<=1000000000-new.units
  ) THEN RAISE(ABORT,'Recipient Cyber Units limit') END;
  UPDATE creators SET
    credits=credits-new.units,
    cosmetics=cosmetics | CASE WHEN new.kind='cosmetic' AND new.note='amber' THEN 1 WHEN new.kind='cosmetic' AND new.note='badge' THEN 2 ELSE 0 END
    WHERE owner=new.sender;
  UPDATE creators SET credits=credits+new.units WHERE owner=new.recipient;
END;

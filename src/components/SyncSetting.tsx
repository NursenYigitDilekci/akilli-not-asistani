import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import { useDatabase } from "../data/DatabaseProvider";
import {
  disableSync,
  enableSync,
  getSyncStatus,
  type SyncStatus,
} from "../sync/syncEngine";
import { currentUserId, useSync } from "../sync/SyncProvider";
import { font, type Palette, spacing, useThemedStyles } from "../ui/theme";
import { Button, FeedbackText } from "./Buttons";
import { SettingBox } from "./ChoiceGroup";

function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("tr-TR", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Bulut eşitlemesi ayarı (BL-11): aç/kapat, son eşitleme, bekleyen değişiklik sayısı ve elle
 * eşitleme. Varsayılan kapalıdır; açmak için giriş gerekir. Cihaz başka hesaba bağlıysa
 * kullanıcıya sorulur (veriler karışmasın).
 */
export function SyncSetting() {
  const styles = useThemedStyles(makeStyles);
  const db = useDatabase();
  const { session, client } = useAuth();
  const { running, lastOutcome, syncNow } = useSync();
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setStatus(await getSyncStatus(db));
    } catch {
      setStatus(null);
    }
  }, [db]);

  useEffect(() => {
    let cancelled = false;
    getSyncStatus(db).then(
      (value) => !cancelled && setStatus(value),
      () => !cancelled && setStatus(null),
    );
    return () => {
      cancelled = true;
    };
  }, [db, lastOutcome, running]);

  async function turnOn(rebind = false) {
    if (client === null || session === null) {
      router.push("/account");
      return;
    }
    setBusy(true);
    try {
      const userId = await currentUserId(client);
      if (userId === null) {
        router.push("/account");
        return;
      }
      const result = await enableSync(db, userId, { rebind });
      if (result === "other_account") {
        askRebind();
        return;
      }
      await syncNow();
    } catch {
      Alert.alert(
        "Açılamadı",
        "Eşitleme açılamadı. Bağlantını kontrol edip tekrar dene.",
      );
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  function askRebind() {
    Alert.alert(
      "Bu telefon başka bir hesaba bağlı",
      "Daha önce başka bir hesapla eşitlendi. Bu hesaba bağlarsan telefondaki notlar bu hesaba da gönderilir. Devam edilsin mi?",
      [
        { text: "Vazgeç", style: "cancel" },
        { text: "Bu hesaba bağla", onPress: () => void turnOn(true) },
      ],
    );
  }

  async function turnOff() {
    setBusy(true);
    try {
      await disableSync(db);
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  const enabled = status?.enabled === true;
  const otherAccount = lastOutcome?.kind === "other_account";

  return (
    <SettingBox
      title="Bulut eşitlemesi"
      hint="Notların ve kategorilerin hesabına yedeklenir ve aynı hesapla girdiğin diğer telefonlarla eşitlenir. Kapalıyken hiçbir not sunucuya gitmez."
    >
      {session === null ? (
        <Button
          label="Önce giriş yap"
          variant="secondary"
          onPress={() => router.push("/account")}
        />
      ) : enabled ? (
        <>
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {running
              ? "Eşitleniyor…"
              : status?.lastSyncAt
                ? `Son eşitleme: ${formatTime(status.lastSyncAt)}`
                : "Henüz eşitlenmedi"}
            {status !== null && status.pending > 0
              ? ` · ${status.pending} değişiklik bekliyor`
              : ""}
          </Text>
          {status?.lastError ? (
            <FeedbackText kind="error" text={status.lastError} />
          ) : null}
          {otherAccount && (
            <FeedbackText
              kind="error"
              text="Bu telefon başka bir hesaba bağlı; eşitleme durduruldu."
            />
          )}
          <Button
            label="Şimdi eşitle"
            variant="secondary"
            disabled={busy || running}
            onPress={() => void syncNow().then(refresh)}
          />
          {otherAccount && (
            <Button
              label="Bu hesaba bağla"
              disabled={busy}
              onPress={askRebind}
            />
          )}
          <Button
            label="Eşitlemeyi kapat"
            variant="secondary"
            disabled={busy}
            onPress={() => void turnOff()}
          />
        </>
      ) : (
        <Button
          label="Eşitlemeyi aç"
          disabled={busy}
          onPress={() => void turnOn()}
        />
      )}
    </SettingBox>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    status: {
      marginTop: spacing.sm,
      fontSize: font.caption,
      color: colors.textMuted,
    },
  });

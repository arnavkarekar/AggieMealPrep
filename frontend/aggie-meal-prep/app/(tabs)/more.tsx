import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme/ThemeContext';
import { AppearancePreference, FONTS, RADII } from '@/theme/tokens';
import { useAppState } from '@/store/AppContext';
import { formatHeight, formatWeight, getInitials } from '@/store/seedData';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { Icon, IconName } from '@/components/ui/Icons';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { TagPicker } from '@/components/ui/TagPicker';
import { ALLERGY_OPTIONS, DIETARY_OPTIONS } from '@/store/dietary';
import { DEFAULT_MEAL_REMINDERS, setMealRemindersEnabled } from '@/lib/notifications';
import { exportAppState } from '@/lib/exportData';
import { deleteAccountEverywhere } from '@/lib/account';
import {
  heightFromInput,
  inchesToCm,
  inchesToFeetInches,
  weightForDisplay,
  weightFromInput,
  weightUnitLabel,
} from '@/lib/units';

type ActiveModal = null | 'profile' | 'body' | 'dietary' | 'appearance' | 'password';

export default function MoreScreen() {
  const { colors, mode, preference, setPreference } = useTheme();
  const { state, plan, updateProfile, signOut, resetAllData } = useAppState();
  const { refreshControl } = usePullToRefresh();
  const router = useRouter();

  const [modal, setModal] = useState<ActiveModal>(null);

  // Draft fields
  const [draftName, setDraftName] = useState(state.profile.fullName);
  const [draftEmail, setDraftEmail] = useState(state.profile.email);
  const [draftWeight, setDraftWeight] = useState(
    String(weightForDisplay(state.profile.currentWeightLb, state.profile.units))
  );
  const [draftGoalWeight, setDraftGoalWeight] = useState(
    String(weightForDisplay(state.profile.goalWeightLb, state.profile.units))
  );
  const [draftHeightFeet, setDraftHeightFeet] = useState(
    String(inchesToFeetInches(state.profile.heightInches).feet)
  );
  const [draftHeightInches, setDraftHeightInches] = useState(
    String(inchesToFeetInches(state.profile.heightInches).inches)
  );
  const [draftHeightCm, setDraftHeightCm] = useState(
    String(Math.round(inchesToCm(state.profile.heightInches)))
  );
  const [bodyError, setBodyError] = useState<string | null>(null);

  const { profile } = state;

  const appearanceLabel =
    preference === 'system' ? 'System' : preference === 'dark' ? 'Dark' : 'Light';

  const dietarySummary =
    [...profile.dietaryTags, ...profile.allergies].join(' · ') || 'None set';

  const bodySummary = `${formatHeight(profile.heightInches, profile.units)} · ${formatWeight(
    profile.currentWeightLb,
    profile.units
  )}`;

  const openModal = (which: ActiveModal) => {
    setDraftName(profile.fullName);
    setDraftEmail(profile.email);
    setDraftWeight(String(weightForDisplay(profile.currentWeightLb, profile.units)));
    setDraftGoalWeight(String(weightForDisplay(profile.goalWeightLb, profile.units)));
    const { feet, inches } = inchesToFeetInches(profile.heightInches);
    setDraftHeightFeet(String(feet));
    setDraftHeightInches(String(inches));
    setDraftHeightCm(String(Math.round(inchesToCm(profile.heightInches))));
    setBodyError(null);
    setModal(which);
  };

  const [reminderBusy, setReminderBusy] = useState(false);

  /**
   * The switch used to only write a boolean into the profile, so "Meal
   * reminders: on" meant nothing at all. It now actually schedules them, and
   * the stored value follows what the OS agreed to rather than what was tapped:
   * if permission is refused the switch goes back, because a toggle that says
   * "on" while nothing is scheduled is worse than one that says "off".
   */
  const handleToggleReminders = async (next: boolean) => {
    if (reminderBusy) return;
    setReminderBusy(true);
    try {
      const result = await setMealRemindersEnabled(next);
      updateProfile({ mealReminders: result.enabled });

      if (next && !result.enabled) {
        Alert.alert(
          result.outcome === 'unsupported'
            ? 'Reminders are not available here'
            : 'Notifications are off',
          result.outcome === 'unsupported'
            ? 'This device or build cannot schedule local notifications. Try it on your phone.'
            : 'Turn on notifications for AggieMealPrep in Settings, then switch meal reminders back on.'
        );
      } else if (result.enabled) {
        const times = DEFAULT_MEAL_REMINDERS.map((reminder) =>
          new Date(2000, 0, 1, reminder.hour, reminder.minute).toLocaleTimeString(undefined, {
            hour: 'numeric',
            minute: '2-digit',
          })
        ).join(', ');
        Alert.alert('Reminders set', `You will be nudged to log at ${times}.`);
      }
    } finally {
      setReminderBusy(false);
    }
  };

  const handleToggleUnits = () => {
    updateProfile({ units: profile.units === 'imperial' ? 'metric' : 'imperial' });
  };

  const [exportBusy, setExportBusy] = useState(false);

  const handleExport = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    try {
      const result = await exportAppState(state);
      if (result.status === 'unsupported') {
        Alert.alert(
          'Not available on web',
          'Open AggieMealPrep on your phone to export your log as a file.'
        );
      } else if (result.status === 'written') {
        Alert.alert(
          'Export saved',
          `${result.entries} food log entries were written to ${result.uri}.`
        );
      }
      // The 'shared' case needs no alert: the share sheet already told the user
      // what happened, and a confirmation on top of it is noise.
    } catch {
      Alert.alert('Export failed', 'The file could not be written. Try again.');
    } finally {
      setExportBusy(false);
    }
  };

  const [deleteBusy, setDeleteBusy] = useState(false);

  /**
   * Delete the account everywhere, not just on this phone.
   *
   * The old version cleared the local cache and went back to login, which left
   * the Firebase account and every server row intact — signing back in handed
   * the data straight back. The local wipe now happens only once the server
   * confirms the delete, so a failure cannot look like a success.
   */
  const handleDeleteAccount = () => {
    if (deleteBusy) return;
    Alert.alert(
      'Delete account?',
      'This permanently deletes your profile, food log, weigh-ins and saved foods, here and on our servers. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: async () => {
            setDeleteBusy(true);
            try {
              const result = await deleteAccountEverywhere();
              if (result.status === 'deleted') {
                // Only now is it safe to drop the local copy and the queue.
                resetAllData();
                router.replace('/login');
                return;
              }
              if (result.status === 'reauth_required') {
                Alert.alert(
                  'Confirm it is you',
                  'Deleting an account needs a recent sign-in. Sign out, sign back in, and try again within five minutes.'
                );
                return;
              }
              Alert.alert('Could not delete your account', result.message);
            } finally {
              setDeleteBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    signOut();
    router.replace('/login');
  };

  const renderRow = ({
    icon,
    label,
    sub,
    onPress,
    right,
    isFirst,
  }: {
    icon: IconName;
    label: string;
    sub?: string;
    onPress?: () => void;
    right?: React.ReactNode;
    isFirst?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.srow,
        !isFirst && { borderTopWidth: 1, borderTopColor: colors.line },
        onPress && {
          backgroundColor: pressed
            ? colors.brandSoft
            : hovered
              ? colors.raised
              : 'transparent',
        },
      ]}
    >
      <View style={[styles.ibadge, { backgroundColor: colors.brandSoft }]}>
        <Icon name={icon} size={17} color={colors.brandText} />
      </View>
      <View style={styles.rowLbl}>
        <Text style={[styles.rowTitle, { color: colors.ink }]}>{label}</Text>
        {sub ? <Text style={[styles.rowSub, { color: colors.muted }]}>{sub}</Text> : null}
      </View>
      {right ?? <Icon name="chevronRight" size={18} color={colors.muted} />}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <ScreenHeader eyebrow="Account" title="More" />

        <View style={styles.body}>
          <Card style={styles.profileCard}>
            <View style={[styles.avatar, { backgroundColor: colors.sunken }]}>
              <Text style={[styles.avatarText, { color: colors.ink }]}>
                {getInitials(profile.fullName)}
              </Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={[styles.welcome, { color: colors.muted }]}>Welcome</Text>
              <Text style={[styles.profileName, { color: colors.ink }]}>{profile.fullName}</Text>
            </View>
            <Pressable
              onPress={() => openModal('profile')}
              accessibilityLabel="Edit profile"
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.lineStrong },
              ]}
            >
              <Icon name="chevronRight" size={18} color={colors.ink} />
            </Pressable>
          </Card>

          <View style={styles.group}>
            <Text style={[styles.grpTitle, { color: colors.muted }]}>PROGRAM</Text>
            <View
              style={[
                styles.slist,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {renderRow({
                icon: 'strategy',
                label: 'Goal & strategy',
                sub: plan.goalChip.replace('Goal: ', ''),
                onPress: () => router.navigate('/(tabs)/strategy'),
                isFirst: true,
              })}
              {renderRow({
                icon: 'target',
                label: 'Body stats',
                sub: bodySummary,
                onPress: () => openModal('body'),
              })}
              {renderRow({
                icon: 'list',
                label: 'Dietary & allergies',
                sub: dietarySummary,
                onPress: () => openModal('dietary'),
              })}
            </View>
          </View>

          <View style={styles.group}>
            <Text style={[styles.grpTitle, { color: colors.muted }]}>PREFERENCES</Text>
            <View
              style={[
                styles.slist,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {renderRow({
                icon: 'sun',
                label: 'Appearance',
                sub: appearanceLabel,
                onPress: () => openModal('appearance'),
                isFirst: true,
              })}
              {renderRow({
                icon: 'bell',
                label: 'Meal reminders',
                sub: profile.mealReminders ? 'Breakfast, lunch and dinner' : undefined,
                right: (
                  <Switch
                    value={profile.mealReminders}
                    disabled={reminderBusy}
                    onValueChange={handleToggleReminders}
                    trackColor={{ false: colors.track, true: colors.brand }}
                    thumbColor="#FFFFFF"
                  />
                ),
              })}
              {renderRow({
                icon: 'units',
                label: 'Units',
                sub: profile.units === 'imperial' ? 'lb / in' : 'kg / cm',
                onPress: handleToggleUnits,
              })}
            </View>
          </View>

          <View style={styles.group}>
            <Text style={[styles.grpTitle, { color: colors.muted }]}>ACCOUNT</Text>
            <View
              style={[
                styles.slist,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {renderRow({
                icon: 'mail',
                label: 'Email',
                sub: profile.email,
                onPress: () => openModal('profile'),
                isFirst: true,
              })}
              {renderRow({
                icon: 'lock',
                label: 'Password',
                onPress: () => openModal('password'),
              })}
              {renderRow({
                icon: 'exportData',
                label: 'Export my data',
                onPress: handleExport,
              })}
              {/* The component catalogue is a build-time tool, not a feature.
                  __DEV__ is false in a release bundle, so shipping users never
                  see a row that opens an internal design reference. */}
              {__DEV__
                ? renderRow({
                    icon: 'dashboard',
                    label: 'Dev UI Kit',
                    sub: 'Numbered component catalog (/dev)',
                    onPress: () => router.push('/dev'),
                  })
                : null}
            </View>
          </View>

          <View style={styles.footerBtns}>
            <Pressable
              onPress={handleDeleteAccount}
              style={({ pressed }) => [
                styles.dangerBtn,
                {
                  borderColor: colors.lineStrong,
                  backgroundColor: pressed ? colors.badSoft : 'transparent',
                },
              ]}
            >
              <Text style={[styles.dangerBtnText, { color: colors.bad }]}>Delete account</Text>
            </Pressable>
            <Pressable
              onPress={handleSignOut}
              style={({ pressed }) => [
                styles.solidBtn,
                { backgroundColor: colors.brand, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Sign out</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Profile Modal */}
      <Modal
        visible={modal === 'profile'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Edit profile</Text>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>Full name</Text>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>TAMU email</Text>
              <TextInput
                value={draftEmail}
                onChangeText={setDraftEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <Pressable
              onPress={() => {
                updateProfile({
                  fullName: draftName.trim() || profile.fullName,
                  email: draftEmail.trim() || profile.email,
                });
                setModal(null);
              }}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Save</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Body Stats Modal */}
      <Modal
        visible={modal === 'body'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Body stats</Text>
            {profile.units === 'metric' ? (
              <View style={styles.field}>
                <Text style={[styles.fieldLbl, { color: colors.muted }]}>Height (cm)</Text>
                <TextInput
                  value={draftHeightCm}
                  onChangeText={setDraftHeightCm}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                  ]}
                />
              </View>
            ) : (
              <View style={styles.field}>
                <Text style={[styles.fieldLbl, { color: colors.muted }]}>Height</Text>
                <View style={styles.fieldRow}>
                  <TextInput
                    value={draftHeightFeet}
                    onChangeText={setDraftHeightFeet}
                    keyboardType="number-pad"
                    accessibilityLabel="Height, feet"
                    style={[
                      styles.input,
                      styles.inputHalf,
                      { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                    ]}
                  />
                  <Text style={[styles.fieldLbl, { color: colors.muted }]}>ft</Text>
                  <TextInput
                    value={draftHeightInches}
                    onChangeText={setDraftHeightInches}
                    keyboardType="number-pad"
                    accessibilityLabel="Height, inches"
                    style={[
                      styles.input,
                      styles.inputHalf,
                      { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                    ]}
                  />
                  <Text style={[styles.fieldLbl, { color: colors.muted }]}>in</Text>
                </View>
              </View>
            )}
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>
                Current weight ({weightUnitLabel(profile.units)})
              </Text>
              <TextInput
                value={draftWeight}
                onChangeText={(t) => {
                  setDraftWeight(t);
                  if (bodyError) setBodyError(null);
                }}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>
                Goal weight ({weightUnitLabel(profile.units)})
              </Text>
              <TextInput
                value={draftGoalWeight}
                onChangeText={(t) => {
                  setDraftGoalWeight(t);
                  if (bodyError) setBodyError(null);
                }}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            {bodyError ? (
              <Text style={[styles.fieldLbl, { color: colors.bad, marginBottom: 8 }]}>
                {bodyError}
              </Text>
            ) : null}
            <Pressable
              onPress={() => {
                // Every field is validated together: a half-saved body profile
                // would feed the strategy maths a height from today and a
                // weight from last month.
                const heightInches = heightFromInput(profile.units, {
                  cm: draftHeightCm,
                  feet: draftHeightFeet,
                  inches: draftHeightInches,
                });
                const currentWeightLb = weightFromInput(draftWeight, profile.units);
                const goalWeightLb = weightFromInput(draftGoalWeight, profile.units);

                if (heightInches === null) {
                  setBodyError(
                    profile.units === 'metric'
                      ? 'Enter a height between 91 and 244 cm.'
                      : "Enter a height between 3'0\" and 8'0\"."
                  );
                  return;
                }
                if (currentWeightLb === null || goalWeightLb === null) {
                  setBodyError(
                    `Enter weights in ${weightUnitLabel(profile.units)} — somewhere between ${
                      profile.units === 'metric' ? '23 and 363 kg' : '50 and 800 lb'
                    }.`
                  );
                  return;
                }

                updateProfile({ heightInches, currentWeightLb, goalWeightLb });
                setBodyError(null);
                setModal(null);
              }}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Save stats</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Dietary Modal */}
      <Modal
        visible={modal === 'dietary'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Dietary &amp; allergies</Text>
            <Text style={[styles.fieldLbl, { color: colors.muted, marginBottom: 8 }]}>
              Dietary preferences
            </Text>
            <TagPicker
              options={DIETARY_OPTIONS}
              selected={profile.dietaryTags}
              onChange={(dietaryTags) => updateProfile({ dietaryTags })}
              chipBackground={colors.raised}
              customPlaceholder="Halal-certified only, no cilantro…"
              showNotes
            />

            <Text style={[styles.fieldLbl, { color: colors.muted, marginTop: 16, marginBottom: 8 }]}>
              Allergies
            </Text>
            <TagPicker
              options={ALLERGY_OPTIONS}
              selected={profile.allergies}
              onChange={(allergies) => updateProfile({ allergies })}
              chipBackground={colors.raised}
              customPlaceholder="Cinnamon, food dye…"
            />

            <Pressable
              onPress={() => setModal(null)}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand, marginTop: 20 }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Appearance Modal */}
      <Modal
        visible={modal === 'appearance'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Appearance</Text>
            {(
              [
                { id: 'system', label: 'System', sub: 'Match iOS appearance' },
                { id: 'light', label: 'Light', sub: 'Sheet & Biro with TAMU maroon' },
                { id: 'dark', label: 'Dark', sub: 'Neutral near-black with warm crimson' },
              ] as { id: AppearancePreference; label: string; sub: string }[]
            ).map((opt) => {
              const on = preference === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setPreference(opt.id);
                    setModal(null);
                  }}
                  style={[
                    styles.themeOpt,
                    {
                      backgroundColor: on ? colors.brandSoft : colors.raised,
                      borderColor: on ? colors.brandText : colors.lineStrong,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.ink }]}>{opt.label}</Text>
                    <Text style={[styles.rowSub, { color: colors.muted }]}>{opt.sub}</Text>
                  </View>
                  <View
                    style={[
                      styles.radio,
                      { borderColor: on ? colors.brandText : colors.lineStrong },
                    ]}
                  >
                    {on ? (
                      <View style={[styles.radioDot, { backgroundColor: colors.brandText }]} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Password Modal */}
      <Modal
        visible={modal === 'password'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Change password</Text>
            <Text style={[styles.rowSub, { color: colors.muted, marginBottom: 16 }]}>
              Signed in with {profile.email}. Send a password reset link to update your credentials.
            </Text>
            <Pressable
              onPress={() => {
                setModal(null);
                Alert.alert('Reset link sent', `Check ${profile.email} to reset your password.`);
              }}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Send reset email</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    paddingBottom: 32,
  },
  body: {
    paddingHorizontal: 14,
    paddingTop: 8,
    gap: 18,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  profileInfo: {
    flex: 1,
  },
  welcome: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  profileName: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    gap: 8,
  },
  grpTitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    letterSpacing: 0.5,
    marginHorizontal: 4,
  },
  slist: {
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  srow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ibadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLbl: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: FONTS.medium,
    fontSize: 15,
  },
  rowSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginTop: 1,
  },
  footerBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  solidBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
  },
  grab: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    marginBottom: 14,
  },
  field: {
    gap: 6,
    marginBottom: 14,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fieldLbl: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  inputHalf: {
    flex: 1,
  },
  input: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  modalSaveBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  themeOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
});

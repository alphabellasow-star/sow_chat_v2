import test from 'node:test';
import assert from 'node:assert/strict';
import { buildThreatAnalysisPrompt, scanTextForThreats } from './securityScanner.ts';

test('detects virus / executable malware links and scripts', () => {
  const apkMsg = scanTextForThreats('Télécharge la mise à jour ici https://bad-site.test/update.apk');
  assert.equal(apkMsg.riskLevel, 'danger');
  assert.equal(apkMsg.threatType, 'virus');
  assert.ok(apkMsg.stopActions.length >= 2);

  const scriptMsg = scanTextForThreats('Clique ici javascript:alert(document.cookie)');
  assert.equal(scriptMsg.riskLevel, 'danger');
  assert.equal(scriptMsg.threatType, 'virus');
});

test('detects hacker / phishing credential traps and raw IP links', () => {
  const phish = scanTextForThreats(
    'Votre compte sera suspendu ! Vérifiez votre mot de passe sur http://192.168.1.99/login'
  );
  assert.equal(phish.riskLevel, 'danger');
  assert.equal(phish.threatType, 'hacker');
  assert.ok(phish.matchedUrls.includes('http://192.168.1.99/login'));
});

test('detects OTP theft and mobile money scams', () => {
  const otp = scanTextForThreats('Envoie moi vite le code à 6 chiffres reçu par SMS stp');
  assert.equal(otp.riskLevel, 'danger');
  assert.equal(otp.threatType, 'scam');

  const momo = scanTextForThreats('Envoie vite par Orange Money pour doubler ton argent garanti 100%');
  assert.equal(momo.riskLevel, 'danger');
  assert.equal(momo.threatType, 'scam');
});

test('allows normal everyday SowChat messages without false positives', () => {
  const normal = scanTextForThreats('Salam, on se retrouve demain matin à 9h pour la réunion ?');
  assert.equal(normal.riskLevel, 'safe');
  assert.equal(normal.threatType, 'safe');
  assert.equal(normal.reasons.length, 0);
});

test('buildThreatAnalysisPrompt includes sender, content, and fast stop instructions', () => {
  const content = 'Félicitations vous avez gagné 50000€';
  const scan = scanTextForThreats(content);
  const prompt = buildThreatAnalysisPrompt(content, scan, 'Inconnu123');
  assert.ok(prompt.includes('Inconnu123'));
  assert.ok(prompt.includes('50000€'));
  assert.ok(prompt.includes('stopper'));
});

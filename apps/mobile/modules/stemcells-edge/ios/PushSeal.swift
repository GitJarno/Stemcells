import CryptoKit
import Foundation
import Security

/// The phone's push key, and the opening of what a Mac sealed to it. The app makes the key and
/// hands each Mac its public half; the notification extension opens each push with it, so Apple
/// carries the words without reading them. The same file builds into both (`sealedPush.ts`).
///
/// The app and the extension each list one keychain group, the same one, so an item with no
/// group named lands in it and both read it.
enum PushSeal {
  /// HPKE base mode, DHKEM(P-256, HKDF-SHA256), HKDF-SHA256, AES-256-GCM (the Mac's `seal.ts`).
  static let suite = HPKE.Ciphersuite.P256_SHA256_AES_GCM_256
  static let info = Data("stemcells push v1".utf8)
  private static let service = "sh.stemcells.push-seal"
  private static let account = "v1"
  private static let encapsulatedKeyLength = 65

  /// The words a Mac sealed: what the lock screen shows, the Cell's group, and what a tap opens.
  struct Opened: Decodable {
    let title: String
    let body: String
    let threadId: String
    let data: [String: String]
  }

  /// The public half as an uncompressed point in base64, made the first time; nil when the
  /// Keychain refuses, and the phone then registers without one.
  static func publicKey() -> String? {
    if let key = privateKey() { return encoded(key) }
    let key = P256.KeyAgreement.PrivateKey()
    let item: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      // The extension opens pushes on a locked phone; the key never leaves this device.
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      kSecValueData as String: key.rawRepresentation,
    ]
    switch SecItemAdd(item as CFDictionary, nil) {
    case errSecSuccess: return encoded(key)
    case errSecDuplicateItem: return privateKey().map(encoded)
    default: return nil
    }
  }

  /// `sealed` (the encapsulated key, then the ciphertext, in base64) opened; nil for anything
  /// this phone's key can't open.
  static func open(_ sealed: String) -> Opened? {
    guard let blob = Data(base64Encoded: sealed), blob.count > encapsulatedKeyLength,
      let key = privateKey()
    else { return nil }
    do {
      var recipient = try HPKE.Recipient(
        privateKey: key,
        ciphersuite: suite,
        info: info,
        encapsulatedKey: blob.prefix(encapsulatedKeyLength)
      )
      let plain = try recipient.open(blob.dropFirst(encapsulatedKeyLength))
      return try JSONDecoder().decode(Opened.self, from: plain)
    } catch {
      return nil
    }
  }

  private static func privateKey() -> P256.KeyAgreement.PrivateKey? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
      let raw = item as? Data
    else { return nil }
    return try? P256.KeyAgreement.PrivateKey(rawRepresentation: raw)
  }

  private static func encoded(_ key: P256.KeyAgreement.PrivateKey) -> String {
    key.publicKey.x963Representation.base64EncodedString()
  }
}

import UserNotifications

/// Opens a sealed push before iOS shows it (`PushSeal.swift`). Apple carries only a cover line
/// for the push's kind; this puts the Cell's words, its group and the link a tap opens back in.
/// A push it can't open (before the first unlock after a restart, say) shows its cover, never an
/// empty alert, and a tap on it opens the app rather than the Cell, whose ids are sealed too.
final class NotificationService: UNNotificationServiceExtension {
  private var deliver: ((UNNotificationContent) -> Void)?
  private var cover: UNNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    deliver = contentHandler
    cover = request.content
    guard let sealed = request.content.userInfo["sealed"] as? String,
      let opened = PushSeal.open(sealed),
      let content = request.content.mutableCopy() as? UNMutableNotificationContent
    else {
      contentHandler(request.content)
      return
    }
    content.title = opened.title
    content.body = opened.body
    if !opened.threadId.isEmpty { content.threadIdentifier = opened.threadId }
    var userInfo = content.userInfo
    userInfo.removeValue(forKey: "sealed")
    // Expo hands the app `body` as the notification's data, as an unsealed push carries it.
    userInfo["body"] = opened.data
    content.userInfo = userInfo
    contentHandler(content)
  }

  override func serviceExtensionTimeWillExpire() {
    if let deliver, let cover { deliver(cover) }
  }
}

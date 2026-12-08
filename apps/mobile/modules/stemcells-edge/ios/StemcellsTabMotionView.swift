import ExpoModulesCore
import UIKit

/// Native 120 fps directional vertical tab transition host for the vertical side rail.
///
/// Attaches a transparent delegate proxy to the sibling `RNSTabBarController` so tab switches along
/// the vertical side rail start moving on Frame 0 purely on UIKit's compositor (`UIViewPropertyAnimator`
/// / Core Animation), independent of the JS thread, while keeping the floating Liquid Glass rail
/// chrome stationary above the gliding content. Compact horizontal tab bars are left untouched.
final class StemcellsTabMotionView: ExpoView {
  var selectedSlot: String = "" {
    didSet {
      guard selectedSlot != oldValue, !selectedSlot.isEmpty else { return }
      coordinator.prepareProgrammaticTransition(toSlot: selectedSlot)
    }
  }

  var readySlots: [String] = [] {
    didSet {
      coordinator.readySlots = Set(readySlots)
    }
  }

  var backdropColor: UIColor? {
    didSet {
      coordinator.backdropColor = backdropColor
    }
  }

  private let coordinator = TabMotionCoordinator()
  private var attachScheduled = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isHidden = true
    isUserInteractionEnabled = false
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      coordinator.detach()
    } else {
      attachToTabBarController()
      if !coordinator.isAttached, !attachScheduled {
        attachScheduled = true
        DispatchQueue.main.async { [weak self] in
          guard let self else { return }
          self.attachScheduled = false
          if self.window != nil { self.attachToTabBarController() }
        }
      }
    }
  }

  deinit {
    coordinator.detach()
  }

  /// Finds the sibling `UITabBarController` in O(1) without walking deep view subtrees.
  private func attachToTabBarController() {
    guard let parent = superview else { return }
    if let tbc = Self.findTabBarController(in: parent, maxDepth: 4) {
      coordinator.attach(to: tbc)
    }
  }

  private static func findTabBarController(in view: UIView, maxDepth: Int) -> UITabBarController? {
    if let tbc = view.next as? UITabBarController {
      return tbc
    }
    guard maxDepth > 0 else { return nil }
    for subview in view.subviews {
      if let found = findTabBarController(in: subview, maxDepth: maxDepth - 1) {
        return found
      }
    }
    return nil
  }
}

// MARK: - Transition Coordinator

private final class TabMotionCoordinator {
  var readySlots: Set<String> = []
  var backdropColor: UIColor?

  private weak var tabBarController: UITabBarController?
  private weak var originalDelegate: UITabBarControllerDelegate?
  private var delegateProxy: TabMotionDelegateProxy?

  // Pending outgoing capture taken synchronously before UIKit detaches `fromVC.view`.
  private struct PendingCapture {
    let fromKey: String
    let fromIndex: Int
    let ghost: UIView
    let startTransform: CGAffineTransform
    let startAlpha: CGFloat
  }

  private var pendingCapture: PendingCapture?
  private var transitionGen = 0
  private var activeAnimators: [UIViewPropertyAnimator] = []
  private weak var activeIncomingView: UIView?
  private var activeOutgoingGhost: UIView?
  private var activeBackdrop: UIView?
  private var pendingStartObserver: CFRunLoopObserver?

  var isAttached: Bool { tabBarController != nil }

  func attach(to controller: UITabBarController) {
    if tabBarController === controller { return }
    detach()
    tabBarController = controller
    // Preserve RNSTabBarController's own delegate (normally itself) and forward everything through our proxy.
    let existing = controller.delegate
    if let existingProxy = existing as? TabMotionDelegateProxy {
      originalDelegate = existingProxy.originalDelegate
    } else {
      originalDelegate = existing
    }
    let proxy = TabMotionDelegateProxy(originalDelegate: originalDelegate, coordinator: self)
    delegateProxy = proxy
    controller.delegate = proxy
  }

  func detach() {
    cancelPendingStartObserver()
    teardownActiveTransition()
    pendingCapture = nil
    if let controller = tabBarController, controller.delegate === delegateProxy {
      controller.delegate = originalDelegate
    }
    delegateProxy = nil
    originalDelegate = nil
    tabBarController = nil
  }

  /// Whether the system draws a vertical side bar (`verticalBarEdge` is `.leading` or `.trailing`).
  private func hasVerticalRail(in controller: UITabBarController) -> Bool {
    #if canImport(UIKit, _version: 9127.0.85)
    if #available(iOS 27.1, *) {
      switch controller.traitCollection.verticalBarEdge {
      case .leading, .trailing: return true
      default: return false
      }
    }
    #endif
    return false
  }

  /// Called synchronously in `shouldSelectTab:` / `shouldSelect:` BEFORE UIKit detaches the outgoing view.
  func prepareUserTransition(
    in controller: UITabBarController,
    from fromVC: UIViewController?,
    to toVC: UIViewController?
  ) {
    guard hasVerticalRail(in: controller),
          let fromVC, let toVC, fromVC !== toVC,
          let fromKey = slotKey(of: fromVC),
          let toKey = slotKey(of: toVC),
          let fromIndex = tabIndex(of: fromVC, in: controller),
          let toIndex = tabIndex(of: toVC, in: controller),
          fromIndex != toIndex
    else {
      pendingCapture = nil
      return
    }
    // Only glide when the destination screen is already warm/ready; an unmounted tab still uses
    // RNSTabBarController's selection cover so it never flashes blank.
    guard isSlotReady(toKey, viewController: toVC) else {
      pendingCapture = nil
      return
    }
    captureOutgoing(from: fromVC, key: fromKey, index: fromIndex)
  }

  /// Called when JS updates `selectedSlot` just before `Tabs.Host` commits a programmatic switch.
  func prepareProgrammaticTransition(toSlot targetSlot: String) {
    guard let controller = tabBarController,
          hasVerticalRail(in: controller),
          let fromVC = currentSelectedViewController(in: controller),
          let fromKey = slotKey(of: fromVC),
          fromKey != targetSlot,
          let fromIndex = tabIndex(of: fromVC, in: controller),
          let toVC = viewController(forSlot: targetSlot, in: controller),
          let toIndex = tabIndex(of: toVC, in: controller),
          fromIndex != toIndex,
          isSlotReady(targetSlot, viewController: toVC)
    else {
      return
    }
    captureOutgoing(from: fromVC, key: fromKey, index: fromIndex)
  }

  private func captureOutgoing(from fromVC: UIViewController, key fromKey: String, index fromIndex: Int) {
    guard fromVC.isViewLoaded, let fromView = fromVC.view, fromView.window != nil else {
      pendingCapture = nil
      return
    }

    // Snapshot presentation transform & opacity BEFORE stopping any in-flight animators
    // so rapid tap-tap-tap retargeting continues seamlessly from the exact on-screen position.
    let liveTransform = fromView.layer.presentation()?.affineTransform() ?? fromView.transform
    let liveAlpha = CGFloat(fromView.layer.presentation()?.opacity ?? Float(fromView.alpha))

    // Stop any previous transition immediately and discard any third tab's ghost so nothing bleeds through.
    cancelPendingStartObserver()
    stopAnimators()
    activeOutgoingGhost?.removeFromSuperview()
    activeOutgoingGhost = nil
    activeBackdrop?.removeFromSuperview()
    activeBackdrop = nil

    // Reset the outgoing view's model properties before snapshotting so the GPU snapshot captures
    // full-opacity, identity-positioned content; we apply `liveTransform` & `liveAlpha` onto the ghost.
    fromView.layer.removeAllAnimations()
    let snapshot = fromView.snapshotView(afterScreenUpdates: false)
    fromView.transform = .identity
    fromView.alpha = 1
    activeIncomingView = nil

    guard let ghost = snapshot else {
      pendingCapture = nil
      return
    }
    ghost.isUserInteractionEnabled = false
    pendingCapture = PendingCapture(
      fromKey: fromKey,
      fromIndex: fromIndex,
      ghost: ghost,
      startTransform: liveTransform,
      startAlpha: liveAlpha
    )
  }

  /// Called synchronously in `didSelectTab:` / `didSelect:` right after UIKit attaches `toVC.view`.
  func performTransition(
    in controller: UITabBarController,
    from fromVC: UIViewController?,
    to toVC: UIViewController?
  ) {
    let capture = pendingCapture
    pendingCapture = nil

    guard hasVerticalRail(in: controller),
          let toVC, toVC.isViewLoaded,
          let toView = toVC.view,
          let container = toView.superview
    else {
      return
    }

    // Remove any background prewarming screen RNSTabBarController placed at index 0 so it can
    // never bleed through behind the cross-fade.
    removePrewarmingSubviews(in: controller, keeping: toView)

    guard let capture,
          let toIndex = tabIndex(of: toVC, in: controller),
          let direction = TabMotion.direction(from: capture.fromIndex, to: toIndex)
    else {
      teardownActiveTransition()
      toView.layer.removeAllAnimations()
      toView.transform = .identity
      toView.alpha = 1
      return
    }

    cancelPendingStartObserver()
    stopAnimators()
    activeOutgoingGhost?.removeFromSuperview()
    activeBackdrop?.removeFromSuperview()

    transitionGen += 1
    let gen = transitionGen

    let bounds = container.bounds
    let reduce = UIAccessibility.isReduceMotionEnabled
    let travel = TabMotion.travel(forViewportHeight: bounds.height, reduceMotion: reduce)
    let sign = direction.sign

    // Opaque screen-ground backdrop strictly behind the cross-fade so custom themes never flash black/white.
    let backdrop = UIView(frame: bounds)
    backdrop.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    backdrop.backgroundColor = backdropColor ?? controller.view.backgroundColor ?? .systemBackground
    backdrop.isUserInteractionEnabled = false

    let ghost = capture.ghost
    ghost.transform = .identity
    ghost.bounds = CGRect(origin: .zero, size: bounds.size)
    ghost.center = CGPoint(x: bounds.midX, y: bounds.midY)
    ghost.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    ghost.transform = capture.startTransform
    ghost.alpha = capture.startAlpha
    ghost.isUserInteractionEnabled = false

    toView.layer.removeAllAnimations()
    toView.transform = .identity
    if toView.bounds.size != bounds.size {
      toView.frame = bounds
    }
    toView.transform = travel == 0 ? .identity : CGAffineTransform(translationX: 0, y: sign * travel)
    toView.alpha = 0

    container.insertSubview(backdrop, belowSubview: toView)
    container.insertSubview(ghost, aboveSubview: backdrop)

    activeBackdrop = backdrop
    activeOutgoingGhost = ghost
    activeIncomingView = toView

    let startAnimations = { [weak self, weak toView] in
      guard let self, self.transitionGen == gen, let toView else { return }

      let settle = { [weak self, weak toView] in
        guard let self, self.transitionGen == gen else { return }
        ghost.removeFromSuperview()
        backdrop.removeFromSuperview()
        toView?.transform = .identity
        toView?.alpha = 1
        self.activeAnimators.removeAll()
        self.activeOutgoingGhost = nil
        self.activeBackdrop = nil
        self.activeIncomingView = nil
      }

      if reduce {
        let fade = UIViewPropertyAnimator(duration: TabMotion.reducedFadeDuration, curve: .easeOut) {
          ghost.alpha = 0
          toView.alpha = 1
        }
        fade.isUserInteractionEnabled = true
        fade.addCompletion { _ in settle() }
        self.activeAnimators = [fade]
        fade.startAnimation()
        return
      }

      let spring = UISpringTimingParameters(duration: TabMotion.springDuration, bounce: 0)
      let motion = UIViewPropertyAnimator(duration: TabMotion.springDuration, timingParameters: spring)
      motion.isUserInteractionEnabled = true
      motion.addAnimations {
        ghost.transform = CGAffineTransform(translationX: 0, y: -sign * travel)
        toView.transform = .identity
      }
      motion.addCompletion { _ in settle() }

      let fadeOut = UIViewPropertyAnimator(duration: TabMotion.outFadeDuration, curve: .easeOut) {
        ghost.alpha = 0
      }
      fadeOut.isUserInteractionEnabled = true

      let fadeIn = UIViewPropertyAnimator(duration: TabMotion.inFadeDuration, curve: .easeOut) {
        toView.alpha = 1
      }
      fadeIn.isUserInteractionEnabled = true

      self.activeAnimators = [motion, fadeOut, fadeIn]
      motion.startAnimation()
      fadeOut.startAnimation()
      fadeIn.startAnimation()
    }

    if UIView.areAnimationsEnabled {
      startAnimations()
    } else {
      // RNSTabBarController wraps programmatic selection in `UIView.performWithoutAnimation`.
      // Run right before Core Animation commits this same frame so Frame 0 still animates with zero delay.
      scheduleBeforeCommit(startAnimations)
    }
  }

  private func scheduleBeforeCommit(_ work: @escaping () -> Void) {
    cancelPendingStartObserver()
    let observer = CFRunLoopObserverCreateWithHandler(
      kCFAllocatorDefault,
      CFRunLoopActivity.beforeWaiting.rawValue,
      false,
      // Core Animation's commit observer runs at priority 2_000_000; run just ahead of it.
      1_000_000
    ) { [weak self] _, _ in
      self?.cancelPendingStartObserver()
      work()
    }
    guard let observer else {
      DispatchQueue.main.async(execute: work)
      return
    }
    pendingStartObserver = observer
    CFRunLoopAddObserver(CFRunLoopGetMain(), observer, .commonModes)
  }

  private func cancelPendingStartObserver() {
    if let observer = pendingStartObserver {
      CFRunLoopRemoveObserver(CFRunLoopGetMain(), observer, .commonModes)
      pendingStartObserver = nil
    }
  }

  private func stopAnimators() {
    let old = activeAnimators
    activeAnimators.removeAll()
    for animator in old {
      animator.stopAnimation(true)
    }
  }

  private func teardownActiveTransition() {
    transitionGen += 1
    stopAnimators()
    activeOutgoingGhost?.removeFromSuperview()
    activeOutgoingGhost = nil
    activeBackdrop?.removeFromSuperview()
    activeBackdrop = nil
    if let incoming = activeIncomingView {
      incoming.layer.removeAllAnimations()
      incoming.transform = .identity
      incoming.alpha = 1
    }
    activeIncomingView = nil
  }

  private func removePrewarmingSubviews(in controller: UITabBarController, keeping activeView: UIView) {
    guard let screenClass = NSClassFromString("RNSTabsScreenComponentView") else { return }
    for subview in controller.view.subviews {
      if subview !== activeView, subview.isKind(of: screenClass) {
        subview.accessibilityElementsHidden = false
        subview.removeFromSuperview()
      }
    }
  }

  // MARK: - Slot / Index lookup (O(N) over <= 5 tabs)

  private func isSlotReady(_ slotKey: String, viewController: UIViewController) -> Bool {
    if readySlots.contains(slotKey) { return true }
    let selector = NSSelectorFromString("isContentReady")
    if viewController.responds(to: selector),
       let value = viewController.value(forKey: "contentReady") as? Bool {
      return value
    }
    return false
  }

  private func slotKey(of viewController: UIViewController) -> String? {
    if #available(iOS 18.0, *), let id = viewController.tab?.identifier, !id.isEmpty {
      return id
    }
    let selector = NSSelectorFromString("getScreenKeyOrNull")
    if viewController.responds(to: selector),
       let unmanaged = viewController.perform(selector),
       let key = unmanaged.takeUnretainedValue() as? String {
      return key
    }
    return nil
  }

  private func currentSelectedViewController(in controller: UITabBarController) -> UIViewController? {
    if #available(iOS 18.0, *), !controller.tabs.isEmpty {
      return controller.selectedTab?.viewController
    }
    return controller.selectedViewController
  }

  private func viewController(forSlot slot: String, in controller: UITabBarController) -> UIViewController? {
    if #available(iOS 18.0, *), !controller.tabs.isEmpty {
      return controller.tabs.first(where: { $0.identifier == slot })?.viewController
    }
    return controller.viewControllers?.first(where: { slotKey(of: $0) == slot })
  }

  private func tabIndex(of viewController: UIViewController, in controller: UITabBarController) -> Int? {
    if #available(iOS 18.0, *), !controller.tabs.isEmpty {
      if let tab = viewController.tab, let idx = controller.tabs.firstIndex(where: { $0 === tab }) {
        return idx
      }
      return controller.tabs.firstIndex(where: { $0.viewController === viewController })
    }
    return controller.viewControllers?.firstIndex(where: { $0 === viewController })
  }
}

// MARK: - Transparent UITabBarControllerDelegate Proxy

private final class TabMotionDelegateProxy: NSObject, UITabBarControllerDelegate {
  weak var originalDelegate: UITabBarControllerDelegate?
  private weak var coordinator: TabMotionCoordinator?

  init(originalDelegate: UITabBarControllerDelegate?, coordinator: TabMotionCoordinator) {
    self.originalDelegate = originalDelegate
    self.coordinator = coordinator
    super.init()
  }

  override func responds(to aSelector: Selector!) -> Bool {
    if super.responds(to: aSelector) { return true }
    return originalDelegate?.responds(to: aSelector) ?? false
  }

  override func forwardingTarget(for aSelector: Selector!) -> Any? {
    if let originalDelegate, originalDelegate.responds(to: aSelector) {
      return originalDelegate
    }
    return super.forwardingTarget(for: aSelector)
  }

  @available(iOS 18.0, *)
  func tabBarController(_ tabBarController: UITabBarController, shouldSelectTab tab: UITab) -> Bool {
    let allowed = originalDelegate?.tabBarController?(tabBarController, shouldSelectTab: tab) ?? true
    if allowed {
      coordinator?.prepareUserTransition(
        in: tabBarController,
        from: tabBarController.selectedTab?.viewController,
        to: tab.viewController
      )
    }
    return allowed
  }

  @available(iOS 18.0, *)
  func tabBarController(
    _ tabBarController: UITabBarController,
    didSelectTab selectedTab: UITab,
    previousTab: UITab?
  ) {
    originalDelegate?.tabBarController?(tabBarController, didSelectTab: selectedTab, previousTab: previousTab)
    coordinator?.performTransition(
      in: tabBarController,
      from: previousTab?.viewController,
      to: selectedTab.viewController
    )
  }

  func tabBarController(
    _ tabBarController: UITabBarController,
    shouldSelect viewController: UIViewController
  ) -> Bool {
    let allowed = originalDelegate?.tabBarController?(tabBarController, shouldSelect: viewController) ?? true
    if #available(iOS 18.0, *), !tabBarController.tabs.isEmpty {
      return allowed
    }
    if allowed {
      coordinator?.prepareUserTransition(
        in: tabBarController,
        from: tabBarController.selectedViewController,
        to: viewController
      )
    }
    return allowed
  }

  func tabBarController(
    _ tabBarController: UITabBarController,
    didSelect viewController: UIViewController
  ) {
    originalDelegate?.tabBarController?(tabBarController, didSelect: viewController)
    if #available(iOS 18.0, *), !tabBarController.tabs.isEmpty {
      return
    }
    coordinator?.performTransition(
      in: tabBarController,
      from: nil,
      to: viewController
    )
  }
}

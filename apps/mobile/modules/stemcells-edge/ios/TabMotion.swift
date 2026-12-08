import CoreGraphics
import Foundation

/// Calibrated directional vertical tab transition physics for the vertical side rail.
enum TabMotion {
  enum Direction: Int, Equatable {
    /// Moving down the vertical rail (`toIndex > fromIndex`):
    /// outgoing glides up (`0 -> -travel`), incoming rises up from below (`+travel -> 0`).
    case down = 1
    /// Moving up the vertical rail (`toIndex < fromIndex`):
    /// outgoing glides down (`0 -> +travel`), incoming drops down from above (`-travel -> 0`).
    case up = -1

    var sign: CGFloat { CGFloat(rawValue) }
  }

  /// Critically damped spring duration (`bounce: 0`, ~185 ms visible settle, zero overshoot).
  static let springDuration: TimeInterval = 0.23
  /// Faster outgoing dissolve so overlapping dark-mode text never muddies.
  static let outFadeDuration: TimeInterval = 0.10
  /// Crisp incoming fade-in.
  static let inFadeDuration: TimeInterval = 0.15
  /// Reduce Motion cross-fade duration with zero vertical travel.
  static let reducedFadeDuration: TimeInterval = 0.14

  static let travelFraction: CGFloat = 0.14
  static let minTravel: CGFloat = 72
  static let maxTravel: CGFloat = 112

  /// Subtle vertical travel clamped to [72, 112] pt (~95 pt on Duo's 678 pt height),
  /// or 0 when Reduce Motion is enabled.
  static func travel(forViewportHeight height: CGFloat, reduceMotion: Bool) -> CGFloat {
    guard !reduceMotion, height > 0 else { return 0 }
    return min(max(height * travelFraction, minTravel), maxTravel)
  }

  /// Direction along the vertical rail from top-to-bottom tab indices, or nil when unchanged.
  static func direction(from fromIndex: Int, to toIndex: Int) -> Direction? {
    guard fromIndex >= 0, toIndex >= 0, fromIndex != toIndex else { return nil }
    return toIndex > fromIndex ? .down : .up
  }
}

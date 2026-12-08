import ExpoModulesCore

public final class StemcellsEdgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StemcellsEdge")

    // The public key this phone's pushes are sealed to; nil when the Keychain refuses.
    Function("pushSealKey") { () -> String? in
      PushSeal.publicKey()
    }

    View(StemcellsVeilView.self) {
      ViewName("Veil")
      Prop("edge") { (view: StemcellsVeilView, edge: String) in
        view.edge = edge == "bottom" ? .bottom : .top
      }
      Prop("followsBar") { (view: StemcellsVeilView, follows: Bool) in
        view.followsBar = follows
      }
    }

    View(StemcellsTabMotionView.self) {
      ViewName("TabMotion")
      Prop("selectedSlot") { (view: StemcellsTabMotionView, slot: String) in
        view.selectedSlot = slot
      }
      Prop("readySlots") { (view: StemcellsTabMotionView, slots: [String]) in
        view.readySlots = slots
      }
      Prop("backdropColor") { (view: StemcellsTabMotionView, color: UIColor?) in
        view.backdropColor = color
      }
    }
  }
}

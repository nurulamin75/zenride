import SwiftUI

struct ReminderCard: View {
    @Environment(Store.self) private var store
    let reminder: Reminder
    let tone: Tone
    private let blocks = 8

    var body: some View {
        let unit = store.settings.distanceUnit.rawValue
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                Bubble(symbol: reminder.kind.symbol)
                Text(reminder.kind.label).font(.headline)
                Spacer()
                switch reminder.state {
                case .unknown: Tag(text: L("Not set"))
                case .due: Tag(text: L("Due now"), danger: true)
                default: Tag(text: L("%@%% used", "\(Int((reminder.progress * 100).rounded()))"))
                }
            }
            if reminder.state == .unknown {
                Text(L("Log your last oil change and ZenRide will tell you when the next one is due."))
                    .font(.subheadline).foregroundStyle(.secondary).padding(.top, 12)
            } else {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if let left = reminder.remainingDistance {
                        Text(Num.n(abs(left))).font(.system(size: 46, weight: .bold, design: .rounded)).monospacedDigit()
                        Text(left >= 0 ? L("%@ left", unit) : L("%@ over", unit)).foregroundStyle(.secondary)
                    } else if let d = reminder.remainingDays {
                        Text("\(abs(d))").font(.system(size: 46, weight: .bold, design: .rounded))
                        Text(d >= 0 ? L("days left") : L("days late")).foregroundStyle(.secondary)
                    }
                }
                .padding(.top, 14)
                HStack(spacing: 6) {
                    let filled = min(blocks, max(reminder.progress > 0 ? 1 : 0, Int((reminder.progress * Double(blocks)).rounded())))
                    ForEach(0..<blocks, id: \.self) { i in
                        if i < filled {
                            Capsule().fill(reminder.state == .due ? Color.dangerFill : tone.bar)
                        } else {
                            Capsule().strokeBorder(style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])).foregroundStyle(.secondary)
                        }
                    }
                }
                .frame(height: 52)
                .padding(.top, 16)
                .accessibilityHidden(true)
                HStack {
                    if let last = reminder.last { Text(L("Last %1$@ · %2$@", Day.short(last.date), Num.n(last.odometer))) }
                    Spacer()
                    if let d = reminder.remainingDays, reminder.remainingDistance != nil {
                        Text(d >= 0 ? L("due %@", Day.relative(d)) : L("%@ days late", "\(-d)"))
                    } else if let due = store.data.estimatedDueDate(reminder) {
                        Text(L("about %@", Day.short(due)))
                    }
                }
                .font(.footnote).foregroundStyle(.secondary).padding(.top, 10)
            }
        }
        .padding(20)
        .background(reminder.state == .unknown ? Color(.secondarySystemBackground) : tone.fill, in: .rect(cornerRadius: 30, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

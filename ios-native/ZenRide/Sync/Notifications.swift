import UserNotifications

/// Local reminders for services, papers and a quiet log. Rebuilt from scratch on every data change.
@MainActor
enum Notifications {
    private static var center: UNUserNotificationCenter { .current() }

    static func requestPermission() async -> Bool {
        (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    static func reschedule(_ d: AppData) async {
        center.removeAllPendingNotificationRequests()
        guard d.settings.notifications, await center.notificationSettings().authorizationStatus == .authorized else { return }
        for request in requests(d) where !Task.isCancelled { try? await center.add(request) }
    }

    private static func requests(_ d: AppData) -> [UNNotificationRequest] {
        var out: [UNNotificationRequest] = []
        func add(_ id: String, _ date: String, hour: Int, _ title: String, _ body: String) {
            var when = Calendar.current.dateComponents([.year, .month, .day], from: Day.date(date))
            when.hour = hour
            guard let fire = Calendar.current.date(from: when), fire > .now else { return }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            out.append(UNNotificationRequest(identifier: id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
        }

        for v in d.vehicles {
            for r in [d.oilReminder(v)] + d.otherReminders(v) where r.state != .unknown {
                guard let due = [r.dueDate, d.estimatedDueDate(r)].compactMap({ $0 }).min() else { continue }
                let id = "service-\(v.id)-\(r.kind.rawValue)"
                add("\(id)-soon", Day.addDays(due, -3), hour: 9, v.name, L("%@ is due in 3 days", r.kind.label))
                add("\(id)-due", due, hour: 9, v.name, L("%@ is due today", r.kind.label))
            }
        }
        for doc in d.docs {
            guard let exp = doc.expiresOn else { continue }
            add("doc-\(doc.id)-soon", Day.addDays(exp, -14), hour: 9, doc.displayTitle, L("Expires in 14 days"))
            add("doc-\(doc.id)-due", exp, hour: 9, doc.displayTitle, L("Expires today"))
        }
        if let last = d.fuel.map(\.date).max() {
            add("idle", Day.addDays(last, 14), hour: 19, "ZenRide", L("No fill-up logged in 2 weeks"))
        }
        return out
    }
}

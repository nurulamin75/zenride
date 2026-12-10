import Charts
import SwiftUI

struct InsightsView: View {
    @Environment(Store.self) private var store
    @State private var months = 6
    @State private var selected: Date?
    @State private var editor: Editor?

    var body: some View {
        NavigationStack {
            ScrollView {
                if let v = store.activeVehicle { content(v) }
            }
            .navigationTitle("Insights")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AddMenu(editor: $editor) } }
            .editorSheet($editor)
        }
    }

    private func content(_ v: Vehicle) -> some View {
        let s = store.settings
        let stats = store.data.stats(v)
        let buckets = store.data.monthlySpend(v.id, months: months)
        let total = buckets.reduce(0) { $0 + $1.total }
        let pick = buckets.first { b in selected.map { sel in Calendar.current.isDate(b.date, equalTo: sel, toGranularity: .month) } ?? false } ?? buckets.last
        let segs = Array(stats.segments.suffix(12))

        return VStack(spacing: 10) {
            // Spending
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Spending").font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Picker("Range", selection: $months) {
                        Text("3M").tag(3); Text("6M").tag(6); Text("12M").tag(12)
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 170)
                }
                Text(Num.money(total, s, digits: 0)).font(.system(size: 40, weight: .bold, design: .rounded)).monospacedDigit()
                if let pick {
                    Text("\(pick.date.formatted(.dateTime.month(.abbreviated))): fuel \(Num.money(pick.fuel, s, digits: 0)) · service \(Num.money(pick.service, s, digits: 0))")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Chart {
                    ForEach(buckets) { b in
                        BarMark(x: .value("Month", b.date, unit: .month), y: .value("Fuel", b.fuel))
                            .foregroundStyle(by: .value("Type", "Fuel"))
                            .clipShape(.rect(cornerRadius: 8))
                        BarMark(x: .value("Month", b.date, unit: .month), y: .value("Service", b.service))
                            .foregroundStyle(by: .value("Type", "Service"))
                            .clipShape(.rect(cornerRadius: 8))
                    }
                    if let pick {
                        RuleMark(x: .value("Month", pick.date, unit: .month))
                            .foregroundStyle(.clear)
                            .annotation(position: .top, overflowResolution: .init(x: .fit, y: .disabled)) {
                                Text(Num.money(pick.total, s, digits: 0)).font(.caption.weight(.semibold))
                                    .padding(.horizontal, 8).padding(.vertical, 4)
                                    .background(Color(.label), in: .capsule).foregroundStyle(Color(.systemBackground))
                            }
                    }
                }
                .chartForegroundStyleScale(["Fuel": Color.skyBar, "Service": Color.roseBar])
                .chartXAxis { AxisMarks(values: .stride(by: .month)) { _ in AxisValueLabel(format: .dateTime.month(.narrow)) } }
                .chartXSelection(value: $selected)
                .frame(height: 210)
                .padding(.top, 8)
            }
            .padding(20)
            .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 30, style: .continuous))
            .sensoryFeedback(.selection, trigger: pick?.key)

            // Mileage
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Bubble(symbol: "drop")
                    Text("Mileage").font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Spacer()
                    if let a = stats.avgEconomy { Tag(text: "\(Num.n(a, 1)) avg\(stats.estimated ? " ≈" : "")") }
                }
                HStack(spacing: 8) {
                    mini("Best \(s.economyUnit)", stats.bestEconomy.map { Num.n($0, 1) })
                    mini("Last \(s.economyUnit)", stats.lastEconomy.map { Num.n($0, 1) })
                    mini("Per \(s.distanceUnit.rawValue)", stats.costPerDistance.map { Num.money($0, s, digits: 2) })
                }
                if segs.count >= 2 {
                    Chart {
                        if let a = stats.avgEconomy {
                            RuleMark(y: .value("Average", a)).lineStyle(.init(dash: [4, 5])).foregroundStyle(.secondary)
                        }
                        ForEach(segs) { seg in
                            LineMark(x: .value("Date", Day.date(seg.date)), y: .value(s.economyUnit, seg.economy))
                                .interpolationMethod(.linear)
                                .foregroundStyle(Color.primary)
                            PointMark(x: .value("Date", Day.date(seg.date)), y: .value(s.economyUnit, seg.economy))
                                .foregroundStyle(seg.exact ? Color.primary : Color.lilacBar)
                                .symbolSize(seg.id == segs.last?.id ? 80 : 30)
                        }
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .frame(height: 160)
                } else {
                    Text(segs.isEmpty ? "Log two fill-ups to see your mileage trend." : "One more fill-up to draw the trend.")
                        .font(.footnote).foregroundStyle(.secondary).frame(maxWidth: .infinity).padding(.vertical, 18)
                }
            }
            .padding(20)
            .background(Color.lilac, in: .rect(cornerRadius: 30, style: .continuous))

            SectionTitle(text: "All time")
            VStack(spacing: 0) {
                row("Fuel spend", Num.money(stats.fuelSpend, s))
                row("Service spend", Num.money(stats.serviceSpend, s))
                row("Fuel bought", "\(Num.n(stats.totalVolume, 1)) \(s.volumeUnit.rawValue)")
                row("Fill-ups", "\(stats.fills)")
                row("Avg price / \(s.volumeUnit.rawValue)", stats.avgPrice.map { Num.money($0, s, digits: 2) } ?? "—")
                row("Distance measured", "\(Num.n(stats.segments.reduce(0) { $0 + $1.distance })) \(s.distanceUnit.rawValue)", last: true)
            }
            .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26, style: .continuous))
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 24)
    }

    private func mini(_ k: String, _ v: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(k).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            Text(v ?? "—").font(.title3.weight(.bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.background, in: .rect(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func row(_ k: String, _ v: String, last: Bool = false) -> some View {
        VStack(spacing: 0) {
            HStack { Text(k); Spacer(); Text(v).fontWeight(.semibold).monospacedDigit() }
                .padding(.horizontal, 18).frame(minHeight: 50)
            if !last { Divider().padding(.leading, 18) }
        }
        .accessibilityElement(children: .combine)
    }
}

import SwiftUI
import UIKit
import Combine
import UniformTypeIdentifiers

struct Card: Codable, Identifiable {
    var id: String = UUID().uuidString
    var term: String
    var meaning: String
    var examples: [String] = []
    var note: String = ""
    var deck: String = "English Vocabulary"
    var due: Date = .distantPast
    var interval: Double = 0
    var reviews: Int = 0
}

struct Backup: Codable {
    var format = "recall-grove-ios"
    var version = 1
    var cards: [Card]
}

enum Grade: String, CaseIterable {
    case again = "Again", hard = "Hard", good = "Good", easy = "Easy"
    func apply(_ card: inout Card, now: Date = .now) {
        let previous = card.interval
        switch self {
        case .again: card.interval = 10.0 / 1440
        case .hard: card.interval = max(0.5, previous * 1.2)
        case .good: card.interval = max(1, previous * 2)
        case .easy: card.interval = max(4, previous * 3)
        }
        card.due = now.addingTimeInterval(card.interval * 86400)
        card.reviews += 1
    }
}

struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var backup = Backup(cards: [])
    init(backup: Backup) { self.backup = backup }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        backup = try JSONDecoder().decode(Backup.self, from: data)
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: try JSONEncoder().encode(backup))
    }
}

@MainActor final class Grove: ObservableObject {
    @Published private(set) var cards: [Card] = []
    @Published var error: String?
    let file = URL.applicationSupportDirectory.appending(path: "RecallGrove/collection.json")
    private var undoCard: Card?
    init() {
        do {
            if FileManager.default.fileExists(atPath: file.path) {
                cards = try read(Data(contentsOf: file)).cards
            } else {
                guard let url = Bundle.main.url(forResource: "vocabulary", withExtension: "json") else { throw CocoaError(.fileNoSuchFile) }
                guard persist(try read(Data(contentsOf: url)).cards) else { return }
            }
        } catch { self.error = "Could not open the collection: \(error.localizedDescription)" }
    }
    var due: [Card] { cards.filter { $0.due <= .now }.sorted {
        if $0.due == $1.due { return $0.term.localizedStandardCompare($1.term) == .orderedAscending }
        return $0.due < $1.due
    } }
    private func read(_ data: Data) throws -> Backup {
        let backup = try JSONDecoder().decode(Backup.self, from: data)
        guard backup.format == "recall-grove-ios", backup.version == 1,
              Set(backup.cards.map(\.id)).count == backup.cards.count,
              backup.cards.allSatisfy({ !$0.term.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return backup
    }
    @discardableResult private func persist(_ proposed: [Card]) -> Bool {
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(Backup(cards: proposed)).write(to: file, options: .atomic)
            cards = proposed
            return true
        } catch { self.error = "Could not save: \(error.localizedDescription)"; return false }
    }
    @discardableResult func save(_ card: Card) -> Bool {
        var proposed = cards
        if let idx = proposed.firstIndex(where: { $0.id == card.id }) { proposed[idx] = card }
        else { proposed.append(card) }
        return persist(proposed)
    }
    func grade(_ card: Card, _ rating: Grade) {
        var changed = card
        rating.apply(&changed)
        let previous = undoCard
        undoCard = card
        if !save(changed) { undoCard = previous }
    }
    var canUndo: Bool { undoCard != nil }
    func undo() {
        guard let last = undoCard else { return }
        undoCard = nil
        if !save(last) { undoCard = last }
    }
    func remove(_ card: Card) {
        if persist(cards.filter { $0.id != card.id }), undoCard?.id == card.id { undoCard = nil }
    }
    func restore(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            if persist(try read(Data(contentsOf: url)).cards) { undoCard = nil }
        } catch { self.error = "This file is not a valid native Recall Grove backup." }
    }
}

@main struct RecallGroveApp: App {
    @StateObject private var grove = Grove()
    var body: some Scene { WindowGroup { GroveView().environmentObject(grove) } }
}

extension Color {
    static let grove = Color(red: 0.08, green: 0.32, blue: 0.25)
}

struct GroveView: View {
    @EnvironmentObject private var grove: Grove
    var body: some View {
        TabView {
            NavigationStack { StudyView() }.tabItem { Label("Study", systemImage: "leaf") }
            NavigationStack { BrowseView() }.tabItem { Label("Cards", systemImage: "rectangle.on.rectangle") }
            NavigationStack { BackupView() }.tabItem { Label("Backup", systemImage: "externaldrive") }
        }
        .tint(.grove)
        .alert("Recall Grove", isPresented: Binding(get: { grove.error != nil }, set: { if !$0 { grove.error = nil } })) {
            Button("OK") { grove.error = nil }
        } message: { Text(grove.error ?? "") }
    }
}

struct StudyView: View {
    @EnvironmentObject private var grove: Grove
    @State private var revealed = false
    @State private var deck = ""
    private var due: [Card] { grove.due.filter { deck.isEmpty || $0.deck == deck } }
    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                Picker("Deck", selection: $deck) {
                    Text("All decks").tag("")
                    ForEach(Set(grove.cards.map(\.deck)).sorted(), id: \.self) { Text($0).tag($0) }
                }.pickerStyle(.menu)
                Text("\(due.count) due · \(grove.cards.count) cards")
                    .font(.subheadline).foregroundStyle(.secondary).accessibilityAddTraits(.updatesFrequently)
                if let card = due.first {
                    VStack(spacing: 14) {
                        Text(card.deck.uppercased()).font(.caption.weight(.bold)).tracking(2).foregroundStyle(Color.grove)
                        Text(card.term).font(.system(.largeTitle, design: .serif, weight: .bold))
                            .multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
                        if revealed {
                            Divider()
                            VStack(alignment: .leading, spacing: 10) {
                                Text("Meaning").font(.caption.weight(.bold)).foregroundStyle(Color.grove)
                                Text(card.meaning)
                                if !card.examples.isEmpty {
                                    Text("In a sentence").font(.caption.weight(.bold)).foregroundStyle(Color.grove)
                                    ForEach(Array(card.examples.enumerated()), id: \.offset) { item in
                                        Text("\(item.offset + 1). \(item.element)")
                                    }
                                }
                                if !card.note.isEmpty { Text(card.note).font(.footnote).foregroundStyle(.secondary) }
                            }.frame(maxWidth: .infinity, alignment: .leading)
                        } else {
                            Text("What does it mean?").foregroundStyle(.secondary)
                        }
                    }.frame(maxWidth: .infinity, minHeight: revealed ? 200 : 320)
                    .padding(20).background(.background, in: RoundedRectangle(cornerRadius: 24))
                    if revealed {
                        HStack {
                            ForEach(Grade.allCases, id: \.self) { grade in
                                Button(grade.rawValue) { grove.grade(card, grade); revealed = false }
                                    .buttonStyle(.bordered).frame(maxWidth: .infinity)
                            }
                        }.dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    } else {
                        Button { revealed = true } label: {
                            Text("Show answer").frame(maxWidth: .infinity).padding(.vertical, 6)
                        }.buttonStyle(.borderedProminent)
                    }
                } else {
                    Label("No cards due", systemImage: "checkmark.circle").font(.headline).padding(40)
                }
                if grove.canUndo { Button("Undo last rating") { grove.undo(); revealed = false } }
            }.padding()
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle("Recall Grove")
        .onChange(of: deck) { _, _ in revealed = false }
        .onChange(of: due.first?.id) { _, _ in revealed = false }
    }
}

struct BrowseView: View {
    @EnvironmentObject private var grove: Grove
    @State private var query = ""
    @State private var draft: Card?
    @State private var deletion: Card?
    var results: [Card] {
        grove.cards.filter {
            query.isEmpty || $0.term.localizedCaseInsensitiveContains(query) ||
            $0.meaning.localizedCaseInsensitiveContains(query) || $0.deck.localizedCaseInsensitiveContains(query)
        }.sorted { $0.term.localizedStandardCompare($1.term) == .orderedAscending }
    }
    var body: some View {
        List(results) { card in
            Button { draft = card } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Text(card.term).font(.headline).foregroundStyle(.primary)
                    Text(card.deck).font(.caption).foregroundStyle(.secondary)
                }
            }.swipeActions {
                Button("Delete", role: .destructive) { deletion = card }
            }
        }.navigationTitle("Cards").searchable(text: $query)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { draft = Card(term: "", meaning: "") } label: { Label("Add card", systemImage: "plus") }
                }
            }
            .sheet(item: $draft) { card in NavigationStack { CardEditor(card: card) } }
            .alert("Delete card?", isPresented: Binding(get: { deletion != nil }, set: { if !$0 { deletion = nil } })) {
                Button("Delete", role: .destructive) { if let card = deletion { grove.remove(card) }; deletion = nil }
                Button("Cancel", role: .cancel) { deletion = nil }
            } message: { Text(deletion?.term ?? "") }
    }
}

struct CardEditor: View {
    @EnvironmentObject private var grove: Grove
    @Environment(\.dismiss) private var dismiss
    @State private var card: Card
    @State private var examples: String
    init(card: Card) {
        _card = State(initialValue: card)
        _examples = State(initialValue: card.examples.joined(separator: "\n"))
    }
    var body: some View {
        Form {
            TextField("Word or phrase", text: $card.term)
            TextField("Meaning", text: $card.meaning, axis: .vertical)
            TextField("Deck", text: $card.deck)
            TextField("Examples, one per line", text: $examples, axis: .vertical)
            TextField("Usage note (optional)", text: $card.note, axis: .vertical)
        }.navigationTitle("Edit card")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        card.term = card.term.trimmingCharacters(in: .whitespacesAndNewlines)
                        if card.deck.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { card.deck = "English Vocabulary" }
                        card.examples = examples.split(whereSeparator: \.isNewline).map(String.init)
                        if grove.save(card) { dismiss() }
                    }.disabled(card.term.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
                               card.meaning.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
    }
}

struct BackupView: View {
    @EnvironmentObject private var grove: Grove
    @State private var exporting = false
    @State private var importing = false
    @State private var confirmRestore = false
    var body: some View {
        Form {
            Section {
                Button("Export private backup") { exporting = true }
                Button("Restore native backup…") { confirmRestore = true }
            } footer: {
                Text("Your cards and reviews are saved on this iPhone. Keep an exported backup in Files. This app does not automatically sync to GitHub.")
            }
        }.navigationTitle("Backup")
            .confirmationDialog("Replace local cards and study progress?", isPresented: $confirmRestore, titleVisibility: .visible) {
                Button("Choose backup", role: .destructive) { importing = true }
            }
            .fileExporter(isPresented: $exporting, document: BackupDocument(backup: Backup(cards: grove.cards)),
                          contentType: .json, defaultFilename: "Recall Grove Backup") {
                if case .failure(let error) = $0 { grove.error = error.localizedDescription }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) {
                switch $0 {
                case .success(let url): grove.restore(url)
                case .failure(let error): grove.error = error.localizedDescription
                }
            }
    }
}

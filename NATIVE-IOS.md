# Recall Grove for iPhone (native)
This is the SwiftUI app, not the GitHub Pages site. It requires iOS 17 or later.
It includes the published 94-card vocabulary collection, local spaced review,
card editing, and native JSON backups. It does not pull the old app's private
study history, use FSRS, or automatically publish new cards to GitHub.

The native iPhone workflow in GitHub Actions builds an unsigned device IPA.
Download the artifact from a successful run, unzip it on Windows, and sign and
install the IPA using [AltStore Classic](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows).
Keep the same Apple Account for refreshes. Never put signing credentials in GitHub.
To build locally, run `brew install xcodegen` and then `bash build-ios.sh` on a Mac with Xcode.

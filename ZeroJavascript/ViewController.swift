//
//  ViewController.swift
//  ZeroJavascript
//
//  Created by Steve Simkins on 4/23/26.
//

import UIKit
import WebKit

class ViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.navigationDelegate = self
        self.webView.scrollView.isScrollEnabled = false

        let bg = UIColor(red: 0x12/255.0, green: 0x11/255.0, blue: 0x13/255.0, alpha: 1)
        self.view.backgroundColor = bg
        self.webView.isOpaque = false
        self.webView.backgroundColor = bg
        self.webView.scrollView.backgroundColor = bg

        self.webView.configuration.userContentController.add(self, name: "controller")

        self.webView.loadFileURL(Bundle.main.url(forResource: "Main", withExtension: "html")!, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // Override point for customization.
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        // Override point for customization.
    }

}

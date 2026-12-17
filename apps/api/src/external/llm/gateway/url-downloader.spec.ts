import { UrlDownloader } from "./url-downloader"

function fakeFetch(responses: Record<string, () => Response>) {
  return jest.fn(async (input: string | URL | Request) => {
    const respond = responses[input.toString()]
    if (!respond) throw new Error(`Unexpected request to ${input.toString()}`)
    return respond()
  })
}

describe("UrlDownloader", () => {
  it("returns the bytes and the media type of the file", async () => {
    const fetch = fakeFetch({
      "https://files.test/report.pdf": () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "application/pdf" } }),
    })

    const file = await new UrlDownloader(fetch).download(new URL("https://files.test/report.pdf"))

    expect(file).toEqual({ data: new Uint8Array([1, 2, 3]), mediaType: "application/pdf" })
  })

  it("follows a redirect to a public address", async () => {
    const fetch = fakeFetch({
      "https://files.test/old": () =>
        new Response(null, { status: 302, headers: { location: "https://files.test/new" } }),
      "https://files.test/new": () => new Response(new Uint8Array([7])),
    })

    const file = await new UrlDownloader(fetch).download(new URL("https://files.test/old"))

    expect(file.data).toEqual(new Uint8Array([7]))
  })

  it("refuses a redirect to a private network", async () => {
    const fetch = fakeFetch({
      "https://files.test/old": () =>
        new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }),
    })

    await expect(
      new UrlDownloader(fetch).download(new URL("https://files.test/old")),
    ).rejects.toMatchObject({ name: "AI_DownloadError" })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("refuses a local address without calling it", async () => {
    const fetch = fakeFetch({})
    await expect(
      new UrlDownloader(fetch).download(new URL("http://localhost:3000/secret")),
    ).rejects.toThrow()
    expect(fetch).not.toHaveBeenCalled()
  })

  it("fails on an error status", async () => {
    const fetch = fakeFetch({
      "https://files.test/missing": () => new Response("Not found", { status: 404 }),
    })
    await expect(
      new UrlDownloader(fetch).download(new URL("https://files.test/missing")),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it("fails on a file over the size limit", async () => {
    const fetch = fakeFetch({
      "https://files.test/big": () => new Response(new Uint8Array(10)),
    })
    await expect(
      new UrlDownloader(fetch, 5).download(new URL("https://files.test/big")),
    ).rejects.toThrow()
  })
})

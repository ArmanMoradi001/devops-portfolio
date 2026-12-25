// Unit tests for the .NET worker service.
// Run with: dotnet test worker/tests/Worker.Tests.csproj
//
// Program.cs is currently a self-contained console loop with hardcoded Redis
// and Postgres connection strings, so these tests exercise its observable
// seams via reflection and verify the JSON queue contract. Integration tests
// that need live Redis/Postgres are skipped until roadmap.md Stage 2 & Stage 3.

using System;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using Newtonsoft.Json;
using Worker;
using Xunit;

namespace Worker.Tests;

public class ProgramTests
{
    private static readonly MethodInfo GetIpMethod =
        typeof(Program).GetMethod("GetIp", BindingFlags.NonPublic | BindingFlags.Static)
        ?? throw new MissingMethodException(typeof(Program).FullName, "GetIp");

    [Fact]
    public void GetIp_Localhost_ResolvesToAnIPv4Address()
    {
        var ip = (string)GetIpMethod.Invoke(null, new object[] { "localhost" });

        Assert.True(IPAddress.TryParse(ip, out var parsed), $"'{ip}' is not a valid IP address");
        Assert.Equal(AddressFamily.InterNetwork, parsed.AddressFamily);
    }

    [Fact]
    public void GetIp_UnresolvableHost_WrapsSocketException()
    {
        var invocation = Assert.Throws<TargetInvocationException>(
            () => GetIpMethod.Invoke(null, new object[] { "no-such-host.invalid" }));

        var aggregate = Assert.IsType<AggregateException>(invocation.InnerException);
        Assert.IsType<SocketException>(aggregate.InnerException);
    }

    [Fact]
    public void VoteQueuePayload_DeserializesToWorkerContract()
    {
        var definition = new { vote = "", voter_id = "" };

        var vote = JsonConvert.DeserializeAnonymousType(
            "{\"voter_id\":\"abc123\",\"vote\":\"a\"}", definition);

        Assert.NotNull(vote);
        Assert.Equal("a", vote.vote);
        Assert.Equal("abc123", vote.voter_id);
    }

    [Fact]
    public void VoteQueuePayload_MissingFields_FallBackToEmptyStrings()
    {
        var definition = new { vote = "", voter_id = "" };

        var vote = JsonConvert.DeserializeAnonymousType("{}", definition);

        Assert.NotNull(vote);
        Assert.Equal("", vote.vote);
        Assert.Equal("", vote.voter_id);
    }

    [Fact]
    public void VoteQueuePayload_MalformedJson_ThrowsJsonReaderException()
    {
        var definition = new { vote = "", voter_id = "" };

        Assert.Throws<JsonReaderException>(() =>
            JsonConvert.DeserializeAnonymousType("not-json", definition));
    }

    [Fact(Skip = "Requires live Redis and Postgres; implement in roadmap.md Stage 2 (E2E gate)")]
    public void Main_ConsumesQueuedVote_PersistsExactlyOneRowInPostgres()
    {
        // Seed the `votes` Redis list with {"voter_id":"...","vote":"a"}, start
        // Program.Main with configurable host/credentials, and assert the row
        // exists in Postgres and that replaying the same voter_id updates rather
        // than duplicates the row (UpdateVote insert-then-update behavior).
    }
}

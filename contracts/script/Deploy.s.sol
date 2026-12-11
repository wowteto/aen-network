// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {AENNotary} from "../src/AENNotary.sol";
import {PassportRegistry} from "../src/PassportRegistry.sol";
import {SettlementAnchor} from "../src/SettlementAnchor.sol";
import {NodeRegistry} from "../src/NodeRegistry.sol";

interface Vm {
    function envUint(string calldata name) external view returns (uint256);
    function envAddress(string calldata name) external view returns (address);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

/**
 * @notice Deploys the coinless anchor layer. No token contracts, no payable deploys.
 * Usage:
 *   PRIVATE_KEY=0x... GOVERNOR=0x... RELAYER=0x... \
 *   forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast
 *
 * The relayer pays testnet gas; users, humans and agents never need a gas coin.
 * A funded testnet key is an operator credential and is not included in this repository.
 */
contract Deploy {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address governor = vm.envAddress("GOVERNOR");
        address relayer = vm.envAddress("RELAYER");

        vm.startBroadcast(deployerKey);
        AENNotary notary = new AENNotary(relayer);
        PassportRegistry passport = new PassportRegistry(governor);
        SettlementAnchor settlement = new SettlementAnchor(relayer);
        NodeRegistry nodes = new NodeRegistry(governor);
        vm.stopBroadcast();

        // Addresses are emitted by Foundry in broadcast/Deploy.s.sol/<chainId>/run-latest.json.
        notary;
        passport;
        settlement;
        nodes;
    }
}
